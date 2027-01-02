//! Opening an invitation with its private link.

use super::{crypto, edit_key};
use crate::clock::{day_at, now_ms};
use crate::response::api_error;
use subtle::ConstantTimeEq;
use suraluna_core::api_error::ApiError;
use suraluna_core::invitations::lifecycle::InvitationState;
use suraluna_core::invitations::wedding::content::WeddingContent;
use suraluna_store::invitations::Invitation;
use worker::{Env, Error, Request, Response, Result};

pub struct Opened {
    pub invitation: Invitation,
    pub content: WeddingContent,
    /// Draft or online.
    pub state: InvitationState,
}

/// The invitation of a private link that may still be changed, or the answer to
/// give instead. A wrong key and an unknown code give the same answer.
pub async fn open(request: &Request, env: &Env) -> Result<std::result::Result<Opened, Response>> {
    let not_found = || api_error(404, ApiError::NotFound).map(Err);
    let Some((code, key)) = edit_key::private_link(request) else {
        return not_found();
    };
    let key_hash = crypto::hash(&key).await?;
    let invitation = suraluna_store::invitations::by_code(&env.d1("DB")?, &code).await?;
    // Compare even without an invitation, so an unknown code takes as long.
    let stored = invitation
        .as_ref()
        .and_then(|invitation| invitation.key_hash.as_deref())
        .map_or_else(|| "-".repeat(key_hash.len()), str::to_owned);
    let matches: bool = stored.as_bytes().ct_eq(key_hash.as_bytes()).into();
    let Some(invitation) = invitation.filter(|_| matches) else {
        return not_found();
    };
    match invitation.dates().state_on(day_at(now_ms())?) {
        InvitationState::Deleted => not_found(),
        InvitationState::Closed => api_error(410, ApiError::InvitationClosed).map(Err),
        state => {
            let content = stored_content(&invitation)?;
            Ok(Ok(Opened {
                invitation,
                content,
                state,
            }))
        }
    }
}

pub fn stored_content(invitation: &Invitation) -> Result<WeddingContent> {
    invitation
        .content
        .as_deref()
        .and_then(|content| serde_json::from_str(content).ok())
        .ok_or_else(|| Error::RustError("Unreadable invitation content".into()))
}
