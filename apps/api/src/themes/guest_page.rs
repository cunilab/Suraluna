//! What guests see at `/{address}`. Every other path that is not a file of the
//! website ends up here too, and gets its 404 page.

use super::html_response::{page, render};
use super::not_found::not_found;
use crate::clock::{day_at, now_ms};
use crate::invitations::address_lookup::{Lookup, find};
use crate::invitations::open::stored_content;
use suraluna_core::invitations::lifecycle::InvitationState;
use suraluna_core::themes::garden;
use worker::{Env, Error, Method, Request, Response, Result};

pub async fn serve(request: Request, env: &Env) -> Result<Response> {
    if !matches!(request.method(), Method::Get | Method::Head) {
        let mut response = Response::empty()?.with_status(405);
        response.headers_mut().set("Allow", "GET, HEAD")?;
        return Ok(response);
    }
    match find(&request, env).await? {
        Lookup::Found(invitation) => match invitation.dates().state_on(day_at(now_ms())?) {
            InvitationState::Online { .. } => {
                page(200, render(&stored_content(&invitation)?, false)?)
            }
            InvitationState::Closed => {
                let language = stored_content(&invitation)?.language;
                page(410, garden::closed_page(language).ok_or_else(unreadable)?)
            }
            // A draft and a deleted invitation look like an unknown address.
            InvitationState::Draft | InvitationState::Deleted => not_found(env).await,
        },
        Lookup::Moved(to) => {
            let mut response = Response::empty()?.with_status(308);
            response.headers_mut().set("Location", &to)?;
            response.headers_mut().set("Cache-Control", "no-store")?;
            Ok(response)
        }
        Lookup::Nothing => not_found(env).await,
    }
}

/// When something went wrong while making a page.
pub fn failed() -> Result<Response> {
    page(503, garden::failed_page().ok_or_else(unreadable)?)
}

fn unreadable() -> Error {
    Error::RustError("Unreadable guest page texts".into())
}
