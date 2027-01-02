//! Every answer of this Worker: a strict policy that allows no inline script or
//! style and nothing from another site, and nothing that a browser keeps.

use suraluna_themes::{CONTENT_SECURITY_POLICY, garden};
use worker::{Error, Headers, Response, Result};

pub fn page(status: u16, html: String) -> Result<Response> {
    let mut response = Response::from_html(html)?.with_status(status);
    secure(response.headers_mut())?;
    Ok(response)
}

/// The same bytes for every reason, so that it tells nothing.
pub fn not_found() -> Result<Response> {
    page(404, garden::not_found_page().ok_or_else(unreadable)?)
}

/// A yes, and nothing else.
pub fn confirmed() -> Result<Response> {
    let mut response = Response::empty()?.with_status(204);
    secure(response.headers_mut())?;
    Ok(response)
}

/// When something went wrong while making a page.
pub fn failed() -> Result<Response> {
    page(503, garden::failed_page().ok_or_else(unreadable)?)
}

pub fn method_not_allowed() -> Result<Response> {
    let mut response = Response::empty()?.with_status(405);
    secure(response.headers_mut())?;
    response.headers_mut().set("Allow", "GET, HEAD")?;
    Ok(response)
}

fn secure(headers: &mut Headers) -> Result<()> {
    for (name, value) in [
        ("Cache-Control", "no-store"),
        ("Content-Security-Policy", CONTENT_SECURITY_POLICY),
        (
            "Permissions-Policy",
            "camera=(), microphone=(), geolocation=()",
        ),
        ("Referrer-Policy", "no-referrer"),
        ("X-Content-Type-Options", "nosniff"),
        ("X-Frame-Options", "DENY"),
        ("X-Robots-Tag", "noindex, nofollow"),
    ] {
        headers.set(name, value)?;
    }
    Ok(())
}

fn unreadable() -> Error {
    Error::RustError("Unreadable guest page texts".into())
}
