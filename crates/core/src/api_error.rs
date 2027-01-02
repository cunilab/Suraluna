//! Why the API refuses a request, as it says so in `error`. The website has the
//! words.

use serde::Serialize;

#[cfg_attr(test, derive(ts_rs::TS))]
#[derive(Clone, Copy, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum ApiError {
    AddressTaken,
    BodyTooLarge,
    Conflict,
    /// Some typed fields are wrong; `fields` says which.
    Invalid,
    InvalidEditKey,
    InvalidJson,
    InvalidTransactionNumber,
    InvitationClosed,
    InvitationIncomplete,
    MethodNotAllowed,
    NotFound,
    TransactionAlreadyUsed,
    Unauthorized,
    Unavailable,
    UnsupportedMediaType,
}
