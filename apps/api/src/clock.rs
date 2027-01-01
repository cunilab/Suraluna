//! The time of a request. Days are counted in Jakarta.

use chrono::NaiveDate;
use suraluna_core::invitations::calendar::jakarta_day;
use worker::{Date, Error, Result};

pub fn now_ms() -> i64 {
    Date::now().as_millis() as i64
}

pub fn day_at(instant: i64) -> Result<NaiveDate> {
    jakarta_day(instant).ok_or_else(|| Error::RustError("Invalid timestamp".into()))
}
