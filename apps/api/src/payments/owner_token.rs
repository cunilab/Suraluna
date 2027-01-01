//! The owner's token.

use subtle::ConstantTimeEq;
use worker::{Env, Request};

const MIN_BYTES: usize = 32;
const MAX_BYTES: usize = 256;

pub fn authorized(request: &Request, env: &Env) -> bool {
    let Ok(setting) = env.secret("ADMIN_TOKEN") else {
        return false;
    };
    let Ok(Some(header)) = request.headers().get("Authorization") else {
        return false;
    };
    let Some((scheme, candidate)) = header.split_once(' ') else {
        return false;
    };
    if !scheme.eq_ignore_ascii_case("Bearer") {
        return false;
    }
    match (padded(&setting.to_string()), padded(candidate)) {
        (Some(expected), Some(candidate)) => expected.ct_eq(&candidate).into(),
        _ => false,
    }
}

fn padded(token: &str) -> Option<[u8; MAX_BYTES]> {
    if !(MIN_BYTES..=MAX_BYTES).contains(&token.len())
        || !token.bytes().all(|byte| byte.is_ascii_graphic())
    {
        return None;
    }
    let mut bytes = [0; MAX_BYTES];
    bytes[..token.len()].copy_from_slice(token.as_bytes());
    Some(bytes)
}
