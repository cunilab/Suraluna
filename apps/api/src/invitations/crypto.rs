//! Random bytes and SHA-256 from the runtime's Web Crypto.

use worker::{
    Result, js_sys, wasm_bindgen::JsCast, wasm_bindgen_futures::JsFuture, web_sys::Crypto,
    web_sys::WorkerGlobalScope,
};

fn crypto() -> Result<Crypto> {
    let scope: WorkerGlobalScope = js_sys::global().unchecked_into();
    Ok(scope.crypto()?)
}

pub fn fill_random(bytes: &mut [u8]) -> Result<()> {
    crypto()?.get_random_values_with_u8_array(bytes)?;
    Ok(())
}

/// SHA-256 in hex, as a key or token is stored.
pub async fn hash(text: &str) -> Result<String> {
    let digest = crypto()?
        .subtle()
        .digest_with_str_and_u8_array("SHA-256", text.as_bytes())?;
    let digest = JsFuture::from(digest).await?;
    Ok(hex(&js_sys::Uint8Array::new(&digest).to_vec()))
}

pub fn hex(bytes: &[u8]) -> String {
    bytes.iter().map(|byte| format!("{byte:02x}")).collect()
}
