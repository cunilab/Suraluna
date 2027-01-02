//! Confirming a payment.

use crate::clock::{day_at, now_ms};
use crate::json_body::{self, BodyError};
use crate::response::{api_error, api_response};
use serde::Deserialize;
use serde_json::json;
use suraluna_core::api_error::ApiError;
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
        Err(BodyError::TooLarge) => return api_error(413, ApiError::BodyTooLarge),
        Err(BodyError::Invalid) => return api_error(400, ApiError::InvalidJson),
    };
    let transaction = input.transaction_number;
    if !(1..=128).contains(&transaction.len())
        || !transaction.bytes().all(|byte| byte.is_ascii_graphic())
    {
        return api_error(400, ApiError::InvalidTransactionNumber);
    }

    let db = env.d1("DB")?;
    for _ in 0..8 {
        let invitation = suraluna_store::invitations::by_code(&db, code).await?;
        let confirmed_at_ms = now_ms();
        let today = day_at(confirmed_at_ms)?;
        let mut error = (404, ApiError::NotFound);
        if let Some(invitation) = invitation {
            let dates = invitation.dates();
            let state = dates.state_on(today);
            if state != InvitationState::Deleted {
                if invitation.content.is_some()
                    && invitation.address.is_some()
                    && invitation.key_hash.is_some()
                {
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
                error = (409, ApiError::InvitationIncomplete);
            }
        }
        return match store::receipt(&db, &transaction).await? {
            Some(receipt) => answer(code, receipt),
            None => api_error(error.0, error.1),
        };
    }
    api_error(503, ApiError::Unavailable)
}

fn answer(code: &str, receipt: Receipt) -> Result<Response> {
    if receipt.invitation_code != code {
        return api_error(409, ApiError::TransactionAlreadyUsed);
    }
    api_response(
        200,
        json!({ "end_date": receipt.end_date, "address": receipt.address }),
    )
}
