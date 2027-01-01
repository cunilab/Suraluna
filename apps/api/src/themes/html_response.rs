//! Pages made by the Worker, under a policy that allows no inline script or
//! style and nothing from another site.

use crate::clock::now_ms;
use crate::response::secure;
use suraluna_core::invitations::wedding::content::WeddingContent;
use suraluna_core::themes::garden;
use worker::{Error, Response, Result};

const CONTENT_SECURITY_POLICY: &str = "default-src 'none'; style-src 'self'; script-src 'self'; \
     font-src 'self'; img-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";

pub fn render(content: &WeddingContent, preview: bool) -> Result<String> {
    garden::render(content, now_ms(), preview)
        .ok_or_else(|| Error::RustError("Unreadable invitation content".into()))
}

pub fn page(status: u16, html: String) -> Result<Response> {
    let mut response = Response::from_html(html)?.with_status(status);
    secure(response.headers_mut(), CONTENT_SECURITY_POLICY)?;
    Ok(response)
}
