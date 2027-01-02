//! What guests see at `/`. Every other path that is not a file of the theme is
//! not found.

use super::response::{method_not_allowed, not_found, page};
use crate::invitations::address_lookup::find;
use chrono::NaiveDate;
use suraluna_core::invitations::calendar::jakarta_day;
use suraluna_core::invitations::lifecycle::InvitationState;
use suraluna_core::invitations::wedding::content::WeddingContent;
use suraluna_themes::garden;
use worker::{Date, Env, Error, Method, Request, Response, Result};

pub async fn serve(request: Request, env: &Env) -> Result<Response> {
    if !matches!(request.method(), Method::Get | Method::Head) {
        return method_not_allowed();
    }
    if request.path() != "/" {
        return not_found();
    }
    let Some(invitation) = find(&request, env).await? else {
        return not_found();
    };
    let now_ms = Date::now().as_millis() as i64;
    match invitation.dates().state_on(day_at(now_ms)?) {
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
        // A draft and a deleted invitation look like an unknown address.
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
