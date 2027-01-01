//! Page codes, private keys and their hashes, from the runtime's Web Crypto.

use worker::{
    Request, Result, js_sys, wasm_bindgen::JsCast, wasm_bindgen_futures::JsFuture, web_sys::Crypto,
    web_sys::WorkerGlobalScope,
};

const CODE_LENGTH: usize = 20;
const CODE_ALPHABET: &[u8] = b"23456789ABCDEFGHJKMNPQRSTUVWXYZ";
/// 128 bits.
const KEY_BYTES: usize = 16;

fn crypto() -> Result<Crypto> {
    let scope: WorkerGlobalScope = js_sys::global().unchecked_into();
    Ok(scope.crypto()?)
}

pub fn valid_code(code: &str) -> bool {
    code.len() == CODE_LENGTH && code.bytes().all(|byte| CODE_ALPHABET.contains(&byte))
}

pub fn random_code() -> Result<String> {
    let crypto = crypto()?;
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

/// Lowercase hex, as both a key and a first save token are written.
pub fn valid_key(key: &str) -> bool {
    key.len() == KEY_BYTES * 2
        && key
            .bytes()
            .all(|byte| matches!(byte, b'0'..=b'9' | b'a'..=b'f'))
}

pub fn random_key() -> Result<String> {
    let mut bytes = [0; KEY_BYTES];
    crypto()?.get_random_values_with_u8_array(&mut bytes)?;
    Ok(hex(&bytes))
}

/// SHA-256 of a key or token, as stored.
pub async fn hash(key: &str) -> Result<String> {
    let digest = crypto()?
        .subtle()
        .digest_with_str_and_u8_array("SHA-256", key.as_bytes())?;
    let digest = JsFuture::from(digest).await?;
    Ok(hex(&js_sys::Uint8Array::new(&digest).to_vec()))
}

fn hex(bytes: &[u8]) -> String {
    bytes.iter().map(|byte| format!("{byte:02x}")).collect()
}

/// The page code and key of `Authorization: Bearer <code>.<key>`.
pub fn private_link(request: &Request) -> Option<(String, String)> {
    let header = request.headers().get("Authorization").ok().flatten()?;
    let (scheme, link) = header.split_once(' ')?;
    let (code, key) = link.split_once('.')?;
    (scheme.eq_ignore_ascii_case("Bearer") && valid_code(code) && valid_key(key))
        .then(|| (code.to_owned(), key.to_owned()))
}
