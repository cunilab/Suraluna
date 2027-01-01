//! The days a save is measured against.

use crate::clock::{day_at, now_ms};
use suraluna_core::invitations::lifecycle::deletion_cutoff;
use suraluna_store::invitations::Days;
use worker::{Error, Result};

pub fn today() -> Result<Days> {
    let today = day_at(now_ms())?;
    let cutoff =
        deletion_cutoff(today).ok_or_else(|| Error::RustError("Invalid timestamp".into()))?;
    Ok(Days { today, cutoff })
}
