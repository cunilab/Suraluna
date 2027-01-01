use futures_util::StreamExt;
use serde::de::DeserializeOwned;
use subtle::ConstantTimeEq;
use worker::{Env, Request, Result, js_sys, wasm_bindgen::JsCast, web_sys::WorkerGlobalScope};

const MAX_BODY_BYTES: usize = 1024;
const MIN_TOKEN_BYTES: usize = 32;
const MAX_TOKEN_BYTES: usize = 256;
const CODE_LENGTH: usize = 20;
const CODE_ALPHABET: &[u8] = b"23456789ABCDEFGHJKMNPQRSTUVWXYZ";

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
    match (token_bytes(&setting.to_string()), token_bytes(candidate)) {
        (Some(expected), Some(candidate)) => expected.ct_eq(&candidate).into(),
        _ => false,
    }
}

fn token_bytes(token: &str) -> Option<[u8; MAX_TOKEN_BYTES]> {
    if !(MIN_TOKEN_BYTES..=MAX_TOKEN_BYTES).contains(&token.len())
        || !token.bytes().all(|byte| byte.is_ascii_graphic())
    {
        return None;
    }
    let mut bytes = [0; MAX_TOKEN_BYTES];
    bytes[..token.len()].copy_from_slice(token.as_bytes());
    Some(bytes)
}

pub fn valid_code(code: &str) -> bool {
    code.len() == CODE_LENGTH && code.bytes().all(|byte| CODE_ALPHABET.contains(&byte))
}

pub fn random_code() -> Result<String> {
    let scope: WorkerGlobalScope = js_sys::global().unchecked_into();
    let crypto = scope.crypto()?;
    let limit = 256 - 256 % CODE_ALPHABET.len();
    let mut code = String::with_capacity(CODE_LENGTH);
    let mut bytes = [0; CODE_LENGTH];
    while code.len() < CODE_LENGTH {
        crypto.get_random_values_with_u8_array(&mut bytes)?;
        for byte in bytes
            .into_iter()
            .map(usize::from)
            .filter(|&byte| byte < limit)
        {
            code.push(CODE_ALPHABET[byte % CODE_ALPHABET.len()] as char);
            if code.len() == CODE_LENGTH {
                break;
            }
        }
    }
    Ok(code)
}

pub enum BodyError {
    TooLarge,
    Invalid,
}

pub async fn json_body<T: DeserializeOwned>(
    request: &mut Request,
    allow_empty: bool,
) -> std::result::Result<T, BodyError> {
    if request
        .headers()
        .get("Content-Length")
        .ok()
        .flatten()
        .and_then(|length| length.parse::<u64>().ok())
        .is_some_and(|length| length > MAX_BODY_BYTES as u64)
    {
        return Err(BodyError::TooLarge);
    }
    let mut bytes = Vec::new();
    if request.inner().body().is_some() {
        let mut body = request.stream().map_err(|_| BodyError::Invalid)?;
        while let Some(chunk) = body.next().await {
            let chunk = chunk.map_err(|_| BodyError::Invalid)?;
            if chunk.len() > MAX_BODY_BYTES - bytes.len() {
                return Err(BodyError::TooLarge);
            }
            bytes.extend_from_slice(&chunk);
        }
    }
    let bytes = if allow_empty && bytes.is_empty() {
        b"{}"
    } else {
        &bytes[..]
    };
    // Serde also accepts structs as positional sequences. Require a JSON object.
    if bytes
        .iter()
        .find(|byte| !matches!(byte, b' ' | b'\n' | b'\r' | b'\t'))
        != Some(&b'{')
    {
        return Err(BodyError::Invalid);
    }
    serde_json::from_slice(bytes).map_err(|_| BodyError::Invalid)
}
