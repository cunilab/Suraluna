//! Confirming a payment.

use crate::clock::{day_at, now_ms};
use crate::json_body::{self, BodyError};
use crate::response::{api_error, api_response};
use serde::Deserialize;
use serde_json::json;
use suraluna_core::invitations::lifecycle::InvitationState;
use suraluna_core::payments::renewal::paid_through;
use suraluna_store::payments::{self as store, Receipt};
use worker::{Env, Error, Request, Response, Result};

const MAX_BODY_BYTES: usize = 1024;

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct PaymentInput {
    transaction_number: String,
}

pub async fn confirm(mut request: Request, env: &Env, code: &str) -> Result<Response> {
    let input = match json_body::read::<PaymentInput>(&mut request, MAX_BODY_BYTES).await {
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
        let dates = suraluna_store::invitations::dates(&db, code).await?;
        let confirmed_at_ms = now_ms();
        let today = day_at(confirmed_at_ms)?;
        if let Some(dates) = dates {
            let state = dates.state_on(today);
            if state != InvitationState::Deleted {
                let end_date = paid_through(state, today)
                    .ok_or_else(|| Error::RustError("Cannot calculate payment date".into()))?;
                if let Some(receipt) =
                    store::confirm(&db, code, &transaction, confirmed_at_ms, &dates, end_date)
                        .await?
                {
                    return answer(code, receipt);
                }
                // Another write changed the dates before our batch could apply.
                continue;
            }
        }
        return match store::receipt(&db, &transaction).await? {
            Some(receipt) => answer(code, receipt),
            None => api_error(404, "not_found"),
        };
    }
    api_error(503, "unavailable")
}

fn answer(code: &str, receipt: Receipt) -> Result<Response> {
    if receipt.invitation_code != code {
        return api_error(409, "transaction_already_used");
    }
    api_response(
        200,
        json!({ "end_date": receipt.end_date, "address": receipt.address }),
    )
}
