//! The public code of an invitation, which joins it to its payments.

use super::crypto::fill_random;
use worker::Result;

const LENGTH: usize = 20;
const ALPHABET: &[u8] = b"23456789ABCDEFGHJKMNPQRSTUVWXYZ";

pub fn is_valid(code: &str) -> bool {
    code.len() == LENGTH && code.bytes().all(|byte| ALPHABET.contains(&byte))
}

pub(super) fn random() -> Result<String> {
    let limit = 256 - 256 % ALPHABET.len();
    let mut code = String::with_capacity(LENGTH);
    let mut bytes = [0; LENGTH];
    while code.len() < LENGTH {
        fill_random(&mut bytes)?;
        for byte in bytes
            .into_iter()
            .map(usize::from)
            .filter(|&byte| byte < limit)
        {
            code.push(ALPHABET[byte % ALPHABET.len()] as char);
            if code.len() == LENGTH {
                break;
            }
        }
    }
    Ok(code)
}
