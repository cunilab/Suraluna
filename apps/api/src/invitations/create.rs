//! The first save.

use super::address_taken::{address_taken, is_held};
use super::form_input::{body, check, invalid, to_text};
use super::{code, crypto, days, edit_key};
use crate::response::{api_error, api_response};
use serde::Deserialize;
use serde_json::json;
use subtle::ConstantTimeEq;
use suraluna_core::api_error::ApiError;
use suraluna_core::invitations::lifecycle::InvitationState;
use suraluna_core::invitations::wedding::content::WeddingContent;
use suraluna_store::invitations::{self as store, Saved};
use worker::{Env, Request, Response, Result};

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct CreateInput {
    address: String,
    content: WeddingContent,
}

pub async fn create(mut request: Request, env: &Env) -> Result<Response> {
    let mut input: CreateInput = match body(&mut request).await? {
        Ok(input) => input,
        Err(response) => return Ok(response),
    };
    let header = request.headers().get("Authorization")?;
    let Some(key) = header
        .as_deref()
        .and_then(edit_key::bearer)
        .filter(|key| edit_key::is_valid(key))
    else {
        return api_error(400, ApiError::InvalidEditKey);
    };
    let errors = check(&mut input.content, &input.address, None);
    if !errors.is_empty() {
        return invalid(errors);
    }

    let db = env.d1("DB")?;
    let days = days::today()?;
    let key_hash = crypto::hash(key).await?;
    let content = to_text(&input.content)?;
    let saved = Saved {
        address: &input.address,
        content: &content,
        key_hash: &key_hash,
    };
    for _ in 0..4 {
        let code = code::random()?;
        if store::create(&db, &code, &saved, days).await? {
            return api_response(
                201,
                json!({ "code": code, "address": input.address, "revision": 0 }),
            );
        }
        // Check after the insert attempt so concurrent first saves agree.
        let earlier = store::by_key_hash(&db, &key_hash).await?;
        let stored = earlier
            .as_ref()
            .and_then(|row| row.key_hash.as_deref())
            .unwrap_or("----------------------------------------------------------------");
        if let Some(row) = earlier
            .as_ref()
            .filter(|_| bool::from(stored.as_bytes().ct_eq(key_hash.as_bytes())))
        {
            let dates = row.dates();
            return match dates.state_on(days.today) {
                InvitationState::Deleted => api_error(404, ApiError::NotFound),
                InvitationState::Closed => api_error(410, ApiError::InvitationClosed),
                _ => api_response(
                    200,
                    json!({
                        "code": row.code,
                        "address": row.address,
                        "revision": row.revision,
                        "end_date": dates.end_date,
                        "matches": row.address.as_deref() == Some(saved.address)
                            && row.content.as_deref() == Some(saved.content),
                    }),
                ),
            };
        }
        if is_held(&db, &input.address, days).await? {
            return address_taken(&db, &input.address, &input.content, days).await;
        }
    }
    api_error(503, ApiError::Unavailable)
}
