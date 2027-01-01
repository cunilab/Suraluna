//! The private key that lets a customer change an invitation.

use super::code;
use super::crypto::{fill_random, hex};
use worker::{Request, Result};

/// 128 bits.
const BYTES: usize = 16;

/// Lowercase hex, as both a key and a first save token are written.
pub fn is_valid(key: &str) -> bool {
    key.len() == BYTES * 2
        && key
            .bytes()
            .all(|byte| matches!(byte, b'0'..=b'9' | b'a'..=b'f'))
}

pub fn random() -> Result<String> {
    let mut bytes = [0; BYTES];
    fill_random(&mut bytes)?;
    Ok(hex(&bytes))
}

/// The code and key of `Authorization: Bearer <code>.<key>`.
pub fn private_link(request: &Request) -> Option<(String, String)> {
    let header = request.headers().get("Authorization").ok().flatten()?;
    let (scheme, link) = header.split_once(' ')?;
    let (code, key) = link.split_once('.')?;
    (scheme.eq_ignore_ascii_case("Bearer") && code::is_valid(code) && is_valid(key))
        .then(|| (code.to_owned(), key.to_owned()))
}
