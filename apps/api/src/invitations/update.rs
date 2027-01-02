//! A later save.

use super::address_taken::address_taken;
use super::days;
use super::form_input::{address_error, body, check, invalid, to_text};
use super::open::{Opened, open};
use crate::response::{api_error, api_response};
use serde::Deserialize;
use serde_json::json;
use suraluna_core::api_error::ApiError;
use suraluna_core::invitations::field_error::ErrorCode;
use suraluna_core::invitations::lifecycle::InvitationState;
use suraluna_core::invitations::wedding::content::WeddingContent;
use suraluna_store::invitations::{self as store, Saved};
use worker::{Env, Request, Response, Result};

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct UpdateInput {
    address: String,
    /// The revision the customer's tab started from.
    revision: u32,
    content: WeddingContent,
}

pub async fn update(mut request: Request, env: &Env) -> Result<Response> {
    let Opened {
        invitation, state, ..
    } = match open(&request, env).await? {
        Ok(opened) => opened,
        Err(response) => return Ok(response),
    };
    let mut input: UpdateInput = match body(&mut request).await? {
        Ok(input) => input,
        Err(response) => return Ok(response),
    };
    let held = invitation.address.as_deref();
    let mut errors = check(&mut input.content, &input.address, held);
    if input.revision != invitation.revision {
        return api_error(409, ApiError::Conflict);
    }
    if matches!(state, InvitationState::Online { .. })
        && invitation.address.as_deref() != Some(&input.address)
    {
        errors.retain(|error| error.field != "address");
        errors.push(address_error(ErrorCode::AddressFixed));
    }
    if !errors.is_empty() {
        return invalid(errors);
    }

    let db = env.d1("DB")?;
    let days = days::today()?;
    let content = to_text(&input.content)?;
    let Some(key_hash) = invitation.key_hash.as_deref() else {
        return api_error(404, ApiError::NotFound);
    };
    let saved = Saved {
        address: &input.address,
        content: &content,
        key_hash,
    };
    if store::update(&db, &invitation.code, invitation.revision, &saved, days).await? {
        return api_response(
            200,
            json!({ "address": input.address, "revision": invitation.revision + 1 }),
        );
    }

    // Something changed between the read and the write. Say what.
    let Some(current) = store::by_code(&db, &invitation.code).await? else {
        return api_error(404, ApiError::NotFound);
    };
    match current.dates().state_on(days.today) {
        InvitationState::Deleted => api_error(404, ApiError::NotFound),
        InvitationState::Closed => api_error(410, ApiError::InvitationClosed),
        _ if current.revision != invitation.revision => api_error(409, ApiError::Conflict),
        InvitationState::Online { .. } if current.address.as_deref() != Some(&input.address) => {
            invalid(vec![address_error(ErrorCode::AddressFixed)])
        }
        _ => address_taken(&db, &input.address, &input.content, days).await,
    }
}
