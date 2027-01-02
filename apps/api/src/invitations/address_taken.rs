//! The answer to an address somebody else has, with a free one to use instead.

use crate::response::api_response;
use chrono::Datelike;
use serde_json::json;
use suraluna_core::api_error::ApiError;
use suraluna_core::invitations::address;
use suraluna_core::invitations::calendar::parse_date;
use suraluna_core::invitations::wedding::content::WeddingContent;
use suraluna_store::invitations::{Days, held_addresses};
use worker::{D1Database, Response, Result};

pub async fn is_held(db: &D1Database, address: &str, days: Days) -> Result<bool> {
    let held = held_addresses(db, &[address.to_owned()], days).await?;
    Ok(!held.is_empty())
}

pub async fn address_taken(
    db: &D1Database,
    taken: &str,
    content: &WeddingContent,
    days: Days,
) -> Result<Response> {
    let year = parse_date(&content.first.date).map_or(days.today.year(), |date| date.year());
    let candidates = address::suggestions(taken, year);
    let held = held_addresses(db, &candidates, days).await?;
    let suggestion = candidates.iter().find(|address| !held.contains(address));
    api_response(
        409,
        json!({ "error": ApiError::AddressTaken, "suggestion": suggestion }),
    )
}
