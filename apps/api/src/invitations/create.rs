//! The first save.

use super::address_taken::{address_taken, is_held};
use super::form_input::{body, check, invalid, to_text};
use super::{code, crypto, days, edit_key};
use crate::response::{api_error, api_response};
use serde::Deserialize;
use serde_json::json;
use suraluna_core::invitations::wedding::content::WeddingContent;
use suraluna_store::invitations::{self as store, Saved};
use worker::{Env, Request, Response, Result};

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct CreateInput {
    address: String,
    /// Made by the browser, so a first save can be repeated safely.
    attempt: String,
    content: WeddingContent,
}

pub async fn create(mut request: Request, env: &Env) -> Result<Response> {
    let mut input: CreateInput = match body(&mut request).await? {
        Ok(input) => input,
        Err(response) => return Ok(response),
    };
    if !edit_key::is_valid(&input.attempt) {
        return api_error(400, "invalid_json");
    }
    let errors = check(&mut input.content, &input.address);
    if !errors.is_empty() {
        return invalid(errors);
    }

    let db = env.d1("DB")?;
    let days = days::today()?;
    let key = edit_key::random()?;
    let key_hash = crypto::hash(&key).await?;
    let attempt_hash = crypto::hash(&input.attempt).await?;
    let content = to_text(&input.content)?;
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
    if let Some(earlier) = store::retry(&db, &attempt_hash, &saved, days).await? {
        return created(&earlier.code, earlier.revision);
    }
    for _ in 0..4 {
        let code = code::random()?;
        if store::create(&db, &code, &attempt_hash, &saved, days).await? {
            return created(&code, 0);
        }
        if is_held(&db, &input.address, days).await? {
            return address_taken(&db, &input.address, &input.content, days).await;
        }
    }
    api_error(503, "unavailable")
}
