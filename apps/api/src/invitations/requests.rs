//! The couple's side: saving, reading and previewing their page. There is no
//! login; whoever holds the private link may change the page.

use crate::json_body::{self as input, BodyError};
use crate::{api_error, api_response, day_at, guest, keys, now_ms};
use chrono::Datelike;
use serde::Deserialize;
use serde_json::{Value, json};
use subtle::ConstantTimeEq;
use suraluna_core::invitations::address;
use suraluna_core::invitations::wedding::content::{Content, FieldError, parse_date};
use suraluna_core::{PageState, deletion_cutoff};
use suraluna_store::{Days, Page, Saved};
use worker::{D1Database, Env, Error, Request, Response, Result};

const MAX_BODY_BYTES: usize = 16 * 1024;
const FIXED_ADDRESS_MESSAGE: &str = "Alamat tidak bisa diubah setelah halaman terbit.";

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct CreateInput {
    address: String,
    /// Made by the browser, so a first save can be repeated safely.
    attempt: String,
    content: Content,
}

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct UpdateInput {
    address: String,
    /// The revision the couple's tab started from.
    revision: u32,
    content: Content,
}

pub async fn create(mut request: Request, env: &Env) -> Result<Response> {
    let mut input: CreateInput = match body(&mut request).await? {
        Ok(input) => input,
        Err(response) => return Ok(response),
    };
    if !keys::valid_key(&input.attempt) {
        return api_error(400, "invalid_json");
    }
    let errors = check(&mut input.content, &input.address);
    if !errors.is_empty() {
        return invalid(errors);
    }

    let db = env.d1("DB")?;
    let days = days()?;
    let key = keys::random_key()?;
    let key_hash = keys::hash(&key).await?;
    let attempt_hash = keys::hash(&input.attempt).await?;
    let content = to_json(&input.content)?;
    let saved = Saved {
        address: &input.address,
        content: &content,
        key_hash: &key_hash,
    };
    let created = |code: &str, revision: u32| {
        api_response(
            201,
            json!({ "code": code, "key": key, "address": input.address, "revision": revision }),
        )
    };
    if let Some(page) = suraluna_store::retry_page(&db, &attempt_hash, &saved, days).await? {
        return created(&page.code, page.revision);
    }
    for _ in 0..4 {
        let code = keys::random_code()?;
        if suraluna_store::create_page(&db, &code, &attempt_hash, &saved, days).await? {
            return created(&code, 0);
        }
        if is_held(&db, &input.address, days).await? {
            return address_taken(&db, &input.address, &input.content, days).await;
        }
    }
    api_error(503, "unavailable")
}

pub async fn read(request: Request, env: &Env) -> Result<Response> {
    let (page, content, state) = match open(&request, env).await? {
        Ok(opened) => opened,
        Err(response) => return Ok(response),
    };
    let (state, end_date) = match state {
        PageState::Online { end_date } => ("online", Some(end_date)),
        _ => ("draft", None),
    };
    api_response(
        200,
        json!({
            "code": page.code,
            "address": page.address,
            "revision": page.revision,
            "content": content,
            "state": state,
            "end_date": end_date,
        }),
    )
}

/// The guest page as it will look, for a draft too.
pub async fn preview(request: Request, env: &Env) -> Result<Response> {
    let (_, content, _) = match open(&request, env).await? {
        Ok(opened) => opened,
        Err(response) => return Ok(response),
    };
    guest::page_response(200, guest::render(&content, true)?)
}

pub async fn update(mut request: Request, env: &Env) -> Result<Response> {
    let (page, _, state) = match open(&request, env).await? {
        Ok(opened) => opened,
        Err(response) => return Ok(response),
    };
    let mut input: UpdateInput = match body(&mut request).await? {
        Ok(input) => input,
        Err(response) => return Ok(response),
    };
    let mut errors = check(&mut input.content, &input.address);
    if input.revision != page.revision {
        return api_error(409, "conflict");
    }
    if matches!(state, PageState::Online { .. }) && page.address.as_deref() != Some(&input.address)
    {
        errors.retain(|error| error.field != "address");
        errors.push(address_error(FIXED_ADDRESS_MESSAGE));
    }
    if !errors.is_empty() {
        return invalid(errors);
    }

    let db = env.d1("DB")?;
    let days = days()?;
    let content = to_json(&input.content)?;
    let Some(key_hash) = page.key_hash.as_deref() else {
        return api_error(404, "not_found");
    };
    let saved = Saved {
        address: &input.address,
        content: &content,
        key_hash,
    };
    if suraluna_store::update_page(&db, &page.code, page.revision, &saved, days).await? {
        return api_response(
            200,
            json!({ "address": input.address, "revision": page.revision + 1 }),
        );
    }

    // Something changed between the read and the write. Say what.
    let Some(current) = suraluna_store::page_by_code(&db, &page.code).await? else {
        return api_error(404, "not_found");
    };
    match current.dates().state_on(days.today) {
        PageState::Deleted => api_error(404, "not_found"),
        PageState::Closed => api_error(410, "page_closed"),
        _ if current.revision != page.revision => api_error(409, "conflict"),
        PageState::Online { .. } if current.address.as_deref() != Some(&input.address) => {
            invalid(vec![address_error(FIXED_ADDRESS_MESSAGE)])
        }
        _ => address_taken(&db, &input.address, &input.content, days).await,
    }
}

/// The page of a private link that may still be changed, or the answer to give
/// instead. A wrong key and an unknown page give the same answer.
async fn open(
    request: &Request,
    env: &Env,
) -> Result<std::result::Result<(Page, Content, PageState), Response>> {
    let not_found = || api_error(404, "not_found").map(Err);
    let Some((code, key)) = keys::private_link(request) else {
        return not_found();
    };
    let key_hash = keys::hash(&key).await?;
    let page = suraluna_store::page_by_code(&env.d1("DB")?, &code).await?;
    // Compare even without a page, so an unknown code takes as long.
    let stored = page
        .as_ref()
        .and_then(|page| page.key_hash.as_deref())
        .map_or_else(|| "-".repeat(key_hash.len()), str::to_owned);
    let matches: bool = stored.as_bytes().ct_eq(key_hash.as_bytes()).into();
    let Some(page) = page.filter(|_| matches) else {
        return not_found();
    };
    match page.dates().state_on(day_at(now_ms())?) {
        PageState::Deleted => not_found(),
        PageState::Closed => api_error(410, "page_closed").map(Err),
        state => {
            let content = stored_content(&page)?;
            Ok(Ok((page, content, state)))
        }
    }
}

pub fn stored_content(page: &Page) -> Result<Content> {
    page.content
        .as_deref()
        .and_then(|content| serde_json::from_str(content).ok())
        .ok_or_else(|| Error::RustError("Unreadable page content".into()))
}

async fn body<T: serde::de::DeserializeOwned>(
    request: &mut Request,
) -> Result<std::result::Result<T, Response>> {
    // Only this content type makes a browser ask before another site may send.
    let is_json = request
        .headers()
        .get("Content-Type")?
        .is_some_and(|value| value.starts_with("application/json"));
    if !is_json {
        return api_error(415, "unsupported_media_type").map(Err);
    }
    match input::json_body(request, MAX_BODY_BYTES).await {
        Ok(input) => Ok(Ok(input)),
        Err(BodyError::TooLarge) => api_error(413, "body_too_large").map(Err),
        Err(BodyError::Invalid) => api_error(400, "invalid_json").map(Err),
    }
}

fn check(content: &mut Content, address: &str) -> Vec<FieldError> {
    let mut errors = content.check();
    if let Some(message) = address::problem(address) {
        errors.push(address_error(message));
    }
    errors
}

fn address_error(message: &str) -> FieldError {
    FieldError {
        field: "address".into(),
        message: message.into(),
    }
}

fn invalid(errors: Vec<FieldError>) -> Result<Response> {
    let fields: serde_json::Map<String, Value> = errors
        .into_iter()
        .map(|error| (error.field, error.message.into()))
        .collect();
    api_response(422, json!({ "error": "invalid", "fields": fields }))
}

async fn is_held(db: &D1Database, address: &str, days: Days) -> Result<bool> {
    let held = suraluna_store::held_addresses(db, &[address.to_owned()], days).await?;
    Ok(!held.is_empty())
}

async fn address_taken(
    db: &D1Database,
    taken: &str,
    content: &Content,
    days: Days,
) -> Result<Response> {
    let year = parse_date(&content.first.date).map_or(days.today.year(), |date| date.year());
    let candidates = address::suggestions(taken, year);
    let held = suraluna_store::held_addresses(db, &candidates, days).await?;
    let suggestion = candidates.iter().find(|address| !held.contains(address));
    api_response(
        409,
        json!({
            "error": "address_taken",
            "message": address::TAKEN_MESSAGE,
            "suggestion": suggestion,
        }),
    )
}

fn days() -> Result<Days> {
    let today = day_at(now_ms())?;
    let cutoff =
        deletion_cutoff(today).ok_or_else(|| Error::RustError("Invalid timestamp".into()))?;
    Ok(Days { today, cutoff })
}

fn to_json(content: &Content) -> Result<String> {
    serde_json::to_string(content).map_err(|_| Error::RustError("Cannot store content".into()))
}
