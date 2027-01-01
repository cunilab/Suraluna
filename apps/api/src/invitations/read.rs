//! Reading an invitation for the form.

use super::open::{Opened, open};
use crate::response::api_response;
use serde_json::json;
use suraluna_core::invitations::lifecycle::InvitationState;
use worker::{Env, Request, Response, Result};

pub async fn read(request: Request, env: &Env) -> Result<Response> {
    let Opened {
        invitation,
        content,
        state,
    } = match open(&request, env).await? {
        Ok(opened) => opened,
        Err(response) => return Ok(response),
    };
    let (state, end_date) = match state {
        InvitationState::Online { end_date } => ("online", Some(end_date)),
        _ => ("draft", None),
    };
    api_response(
        200,
        json!({
            "code": invitation.code,
            "address": invitation.address,
            "revision": invitation.revision,
            "content": content,
            "state": state,
            "end_date": end_date,
        }),
    )
}
