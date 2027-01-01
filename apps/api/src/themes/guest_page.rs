//! What guests see at `/{address}`. Every other path that is not a file of the
//! site ends up here too, and gets the site's 404 page.

use crate::{day_at, now_ms, page, secure};
use suraluna_core::PageState;
use suraluna_core::invitations::{address, wedding::content::Content};
use suraluna_core::themes::garden::render as guest;
use worker::{Env, Error, Method, Request, Response, Result};

const CONTENT_SECURITY_POLICY: &str = "default-src 'none'; style-src 'self'; script-src 'self'; \
     font-src 'self'; img-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";

pub async fn serve(request: Request, env: &Env) -> Result<Response> {
    if !matches!(request.method(), Method::Get | Method::Head) {
        let mut response = Response::empty()?.with_status(405);
        response.headers_mut().set("Allow", "GET, HEAD")?;
        return Ok(response);
    }
    let path = request.path();
    let name = path.strip_prefix('/').unwrap_or_default();
    if address::problem(name).is_none()
        && let Some(found) = suraluna_store::page_by_address(&env.d1("DB")?, name).await?
    {
        match found.dates().state_on(day_at(now_ms())?) {
            PageState::Online { .. } => {
                return page_response(200, render(&page::stored_content(&found)?, false)?);
            }
            PageState::Closed => return page_response(410, guest::CLOSED_PAGE.into()),
            // A draft and a deleted page look like an address nobody has.
            PageState::Draft | PageState::Deleted => {}
        }
    }
    not_found(env).await
}

pub fn render(content: &Content, preview: bool) -> Result<String> {
    guest::render(content, now_ms(), preview)
        .ok_or_else(|| Error::RustError("Unreadable page content".into()))
}

pub fn page_response(status: u16, html: String) -> Result<Response> {
    let mut response = Response::from_html(html)?.with_status(status);
    secure(response.headers_mut(), CONTENT_SECURITY_POLICY)?;
    Ok(response)
}

async fn not_found(env: &Env) -> Result<Response> {
    // The asset server knows 404.html as /404. The host name is not used.
    let mut page = env
        .assets("ASSETS")?
        .fetch("https://assets.local/404", None)
        .await?;
    // The headers of `_headers` come with the asset.
    let headers = page.headers().clone();
    headers.set("Cache-Control", "no-store")?;
    headers.delete("ETag")?;
    Ok(Response::from_bytes(page.bytes().await?)?
        .with_headers(headers)
        .with_status(404))
}
