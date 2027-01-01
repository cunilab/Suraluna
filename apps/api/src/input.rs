//! Strict JSON request bodies with a size limit.

use futures_util::StreamExt;
use serde::de::DeserializeOwned;
use serde_json::Value;
use worker::Request;

pub enum BodyError {
    TooLarge,
    Invalid,
}

/// Reads at most `limit` bytes and accepts one JSON object. `T` refuses unknown
/// and repeated fields. No body of this API holds a list, and refusing them
/// also stops Serde from reading an object's fields out of a list by position.
pub async fn json_body<T: DeserializeOwned>(
    request: &mut Request,
    limit: usize,
) -> std::result::Result<T, BodyError> {
    if request
        .headers()
        .get("Content-Length")
        .ok()
        .flatten()
        .and_then(|length| length.parse::<u64>().ok())
        .is_some_and(|length| length > limit as u64)
    {
        return Err(BodyError::TooLarge);
    }
    let mut bytes = Vec::new();
    if request.inner().body().is_some() {
        let mut body = request.stream().map_err(|_| BodyError::Invalid)?;
        while let Some(chunk) = body.next().await {
            let chunk = chunk.map_err(|_| BodyError::Invalid)?;
            if chunk.len() > limit - bytes.len() {
                return Err(BodyError::TooLarge);
            }
            bytes.extend_from_slice(&chunk);
        }
    }
    let value: Value = serde_json::from_slice(&bytes).map_err(|_| BodyError::Invalid)?;
    if !value.is_object() || has_list(&value) {
        return Err(BodyError::Invalid);
    }
    // From the text again, because `Value` silently drops a repeated field.
    serde_json::from_slice(&bytes).map_err(|_| BodyError::Invalid)
}

fn has_list(value: &Value) -> bool {
    match value {
        Value::Array(_) => true,
        Value::Object(fields) => fields.values().any(has_list),
        _ => false,
    }
}
