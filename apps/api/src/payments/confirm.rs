//! The owner's side: confirming a payment.

use crate::json_body::{self as input, BodyError};
use crate::{api_error, api_response, day_at, now_ms};
use serde::Deserialize;
use serde_json::json;
use subtle::ConstantTimeEq;
use suraluna_core::PageState;
use suraluna_store::Receipt;
use worker::{Env, Error, Request, Response, Result};

const MAX_BODY_BYTES: usize = 1024;
const MIN_TOKEN_BYTES: usize = 32;
const MAX_TOKEN_BYTES: usize = 256;

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct PaymentInput {
    transaction_number: String,
}

pub fn authorized(request: &Request, env: &Env) -> bool {
    let Ok(setting) = env.secret("ADMIN_TOKEN") else {
        return false;
    };
    let Ok(Some(header)) = request.headers().get("Authorization") else {
        return false;
    };
    let Some((scheme, candidate)) = header.split_once(' ') else {
        return false;
    };
    if !scheme.eq_ignore_ascii_case("Bearer") {
        return false;
    }
    match (token_bytes(&setting.to_string()), token_bytes(candidate)) {
        (Some(expected), Some(candidate)) => expected.ct_eq(&candidate).into(),
        _ => false,
    }
}

fn token_bytes(token: &str) -> Option<[u8; MAX_TOKEN_BYTES]> {
    if !(MIN_TOKEN_BYTES..=MAX_TOKEN_BYTES).contains(&token.len())
        || !token.bytes().all(|byte| byte.is_ascii_graphic())
    {
        return None;
    }
    let mut bytes = [0; MAX_TOKEN_BYTES];
    bytes[..token.len()].copy_from_slice(token.as_bytes());
    Some(bytes)
}

pub async fn confirm_payment(mut request: Request, env: &Env, code: &str) -> Result<Response> {
    let input = match input::json_body::<PaymentInput>(&mut request, MAX_BODY_BYTES).await {
        Ok(input) => input,
        Err(BodyError::TooLarge) => return api_error(413, "body_too_large"),
        Err(BodyError::Invalid) => return api_error(400, "invalid_json"),
    };
    let transaction = input.transaction_number;
    if !(1..=128).contains(&transaction.len())
        || !transaction.bytes().all(|byte| byte.is_ascii_graphic())
    {
        return api_error(400, "invalid_transaction_number");
    }

    let db = env.d1("DB")?;
    for _ in 0..8 {
        let dates = suraluna_store::page_dates(&db, code).await?;
        let confirmed_at_ms = now_ms();
        let today = day_at(confirmed_at_ms)?;
        if let Some(dates) = dates {
            let state = dates.state_on(today);
            if state != PageState::Deleted {
                let end_date = state
                    .paid_through(today)
                    .ok_or_else(|| Error::RustError("Cannot calculate payment date".into()))?;
                if let Some(receipt) = suraluna_store::confirm_payment(
                    &db,
                    code,
                    &transaction,
                    confirmed_at_ms,
                    &dates,
                    end_date,
                )
                .await?
                {
                    return receipt_response(code, receipt);
                }
                // Another write changed the dates before our batch could apply.
                continue;
            }
        }
        return match suraluna_store::receipt(&db, &transaction).await? {
            Some(receipt) => receipt_response(code, receipt),
            None => api_error(404, "not_found"),
        };
    }
    api_error(503, "unavailable")
}

fn receipt_response(code: &str, receipt: Receipt) -> Result<Response> {
    if receipt.page_code != code {
        return api_error(409, "transaction_already_used");
    }
    api_response(
        200,
        json!({ "end_date": receipt.end_date, "address": receipt.address }),
    )
}
