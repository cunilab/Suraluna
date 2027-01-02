//! The answers the Worker makes itself, and their security headers.

use serde_json::{Value, json};
use suraluna_core::api_error::ApiError;
use worker::{Headers, Response, Result};

pub fn api_response(status: u16, body: Value) -> Result<Response> {
    let mut response = Response::from_json(&body)?.with_status(status);
    secure(
        response.headers_mut(),
        "default-src 'none'; frame-ancestors 'none'",
    )?;
    Ok(response)
}

pub fn api_error(status: u16, error: ApiError) -> Result<Response> {
    api_response(status, json!({ "error": error }))
}

pub fn method_not_allowed(method: &str) -> Result<Response> {
    let mut response = api_error(405, ApiError::MethodNotAllowed)?;
    response.headers_mut().set("Allow", method)?;
    Ok(response)
}

pub fn secure(headers: &mut Headers, content_security_policy: &str) -> Result<()> {
    for (name, value) in [
        ("Cache-Control", "no-store"),
        ("Content-Security-Policy", content_security_policy),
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
