//! What guests see at an invitation's address. Every other request that is not
//! for a file of the theme is not found.

use super::response::{confirmed, method_not_allowed, not_found, page};
use crate::invitations::address_lookup::{Setting, find};
use chrono::NaiveDate;
use suraluna_core::invitations::calendar::jakarta_day;
use suraluna_core::invitations::lifecycle::{InvitationState, published_state};
use suraluna_core::invitations::wedding::content::WeddingContent;
use suraluna_store::invitations::guest::Guests;
use suraluna_themes::garden;
use worker::{Date, Error, Request, Response, Result};

pub async fn serve(
    request: Request,
    guests: &Guests,
    setting: &Setting,
    commit: Option<&str>,
) -> Result<Response> {
    // The text as sent: workers-rs reads a method it does not know as GET.
    if !matches!(request.inner().method().as_str(), "GET" | "HEAD") {
        return method_not_allowed();
    }
    // The deploy's smoke test asks whether this version is the one it sent up.
    // Only the commit that runs gets a yes; any other question changes nothing.
    if commit.is_some() && request.headers().get("x-expected-commit")?.as_deref() == commit {
        return confirmed();
    }
    let now_ms = Date::now().as_millis() as i64;
    let today = day_at(now_ms)?;
    let Some(invitation) = find(&request, guests, setting, today).await? else {
        return not_found();
    };
    match published_state(invitation.end_date, today) {
        InvitationState::Online { .. } => {
            let content = stored_content(invitation.content.as_deref())?;
            page(
                200,
                garden::render(&content, now_ms, false).ok_or_else(unreadable)?,
            )
        }
        InvitationState::Closed => {
            let language = stored_content(invitation.content.as_deref())?.language;
            page(410, garden::closed_page(language).ok_or_else(unreadable)?)
        }
        // Neither comes from the guests' door; both would look unknown.
        InvitationState::Draft | InvitationState::Deleted => not_found(),
    }
}

fn day_at(instant: i64) -> Result<NaiveDate> {
    jakarta_day(instant).ok_or_else(|| Error::RustError("Invalid timestamp".into()))
}

fn stored_content(content: Option<&str>) -> Result<WeddingContent> {
    content
        .and_then(|content| serde_json::from_str(content).ok())
        .ok_or_else(unreadable)
}

fn unreadable() -> Error {
    Error::RustError("Unreadable invitation or guest page texts".into())
}
