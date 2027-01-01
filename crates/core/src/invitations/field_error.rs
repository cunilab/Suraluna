//! What is wrong with one typed field, as a code. The website has the words.

use serde::Serialize;

#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum ErrorCode {
    Required,
    ForbiddenCharacter,
    OneLine,
    TooLong,
    WordTooLong,
    TooManyLines,
    InvalidDate,
    InvalidTime,
    EndEqualsStart,
    InvalidMapLink,
    AddressFormat,
    AddressReserved,
    AddressFixed,
}

#[derive(Debug, PartialEq, Serialize)]
pub struct FieldError {
    /// A path such as `first.date`, used by the form to show the message.
    #[serde(skip)]
    pub field: String,
    pub code: ErrorCode,
    /// The limit that was passed, for the codes that have one.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub max: Option<usize>,
}
