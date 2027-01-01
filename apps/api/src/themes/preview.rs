//! The guest page as it will look, for a draft too.

use super::html_response::{page, render};
use crate::invitations::open::open;
use worker::{Env, Request, Response, Result};

pub async fn preview(request: Request, env: &Env) -> Result<Response> {
    let opened = match open(&request, env).await? {
        Ok(opened) => opened,
        Err(response) => return Ok(response),
    };
    page(200, render(&opened.content, true)?)
}
