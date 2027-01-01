//! Results of the statements that D1 runs together.

use worker::{D1Result, Error, Result};

/// The result of the second statement of a two statement batch.
pub(crate) fn second(results: &[D1Result]) -> Result<&D1Result> {
    match results {
        [_, second] => Ok(second),
        _ => Err(Error::RustError("Unexpected batch result".into())),
    }
}

pub(crate) fn changes(result: &D1Result) -> Result<usize> {
    result
        .meta()?
        .and_then(|meta| meta.changes)
        .ok_or_else(|| Error::RustError("Missing D1 changes count".into()))
}
