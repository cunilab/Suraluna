//! What the form sends, and the checks of all of it.

use crate::json_body::{self, BodyError};
use crate::response::{api_error, api_response};
use serde::de::DeserializeOwned;
use serde_json::{Value, json};
use suraluna_core::api_error::ApiError;
use suraluna_core::invitations::address;
use suraluna_core::invitations::field_error::{ErrorCode, FieldError};
use suraluna_core::invitations::wedding::content::WeddingContent;
use worker::{Error, Request, Response, Result};

const MAX_BODY_BYTES: usize = 16 * 1024;

pub async fn body<T: DeserializeOwned>(
    request: &mut Request,
) -> Result<std::result::Result<T, Response>> {
    // Only this content type makes a browser ask before another site may send.
    let is_json = request
        .headers()
        .get("Content-Type")?
        .is_some_and(|value| value.starts_with("application/json"));
    if !is_json {
        return api_error(415, ApiError::UnsupportedMediaType).map(Err);
    }
    match json_body::read(request, MAX_BODY_BYTES).await {
        Ok(input) => Ok(Ok(input)),
        Err(BodyError::TooLarge) => api_error(413, ApiError::BodyTooLarge).map(Err),
        Err(BodyError::Invalid) => api_error(400, ApiError::InvalidJson).map(Err),
    }
}

/// `held` is the address the saved invitation already has.
pub fn check(content: &mut WeddingContent, address: &str, held: Option<&str>) -> Vec<FieldError> {
    let mut errors = content.check();
    if let Some(code) = address::problem_for(address, held) {
        errors.push(address_error(code));
    }
    errors
}

pub fn address_error(code: ErrorCode) -> FieldError {
    FieldError {
        field: "address".into(),
        code,
        max: None,
    }
}

pub fn invalid(errors: Vec<FieldError>) -> Result<Response> {
    let mut fields = serde_json::Map::new();
    for error in errors {
        fields.insert(error.field.clone(), to_value(&error)?);
    }
    api_response(
        422,
        json!({ "error": ApiError::Invalid, "fields": Value::Object(fields) }),
    )
}

pub fn to_text(content: &WeddingContent) -> Result<String> {
    serde_json::to_string(content).map_err(|_| cannot_write())
}

fn to_value(error: &FieldError) -> Result<Value> {
    serde_json::to_value(error).map_err(|_| cannot_write())
}

fn cannot_write() -> Error {
    Error::RustError("Cannot write JSON".into())
}
