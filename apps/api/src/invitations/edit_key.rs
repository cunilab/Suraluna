//! The private key that lets a customer change an invitation.

use super::code;
use worker::Request;

/// 128 bits.
const BYTES: usize = 16;

/// Lowercase hex.
pub fn is_valid(key: &str) -> bool {
    key.len() == BYTES * 2
        && key
            .bytes()
            .all(|byte| matches!(byte, b'0'..=b'9' | b'a'..=b'f'))
}

pub fn bearer(header: &str) -> Option<&str> {
    let (scheme, value) = header.split_once(' ')?;
    scheme.eq_ignore_ascii_case("Bearer").then_some(value)
}

/// The code and key of `Authorization: Bearer <code>.<key>`.
pub fn private_link(request: &Request) -> Option<(String, String)> {
    let header = request.headers().get("Authorization").ok().flatten()?;
    let link = bearer(&header)?;
    let (code, key) = link.split_once('.')?;
    (code::is_valid(code) && is_valid(key)).then(|| (code.to_owned(), key.to_owned()))
}
