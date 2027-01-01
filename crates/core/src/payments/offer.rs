//! The one offer: a price for some months online.

use chrono::{Months, NaiveDate};

pub const PRICE_IDR: u32 = 149_000;
pub const ACCESS_MONTHS: u32 = 3;

/// Adds calendar months and clamps the day to the last day of a shorter month.
/// Returns None if the resulting date is outside the supported range.
pub fn end_date(start: NaiveDate) -> Option<NaiveDate> {
    start.checked_add_months(Months::new(ACCESS_MONTHS))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn offer_ends_three_calendar_months_after_start() {
        assert_eq!(PRICE_IDR, 149_000);
        for (start, end) in [
            ((2026, 7, 15), (2026, 10, 15)),
            ((2026, 11, 30), (2027, 2, 28)),
            ((2027, 11, 30), (2028, 2, 29)),
            ((2026, 1, 31), (2026, 4, 30)),
            ((2026, 8, 31), (2026, 11, 30)),
        ] {
            let start = NaiveDate::from_ymd_opt(start.0, start.1, start.2).unwrap();
            let end = NaiveDate::from_ymd_opt(end.0, end.1, end.2).unwrap();
            assert_eq!(end_date(start), Some(end));
        }
    }

    #[test]
    fn date_overflow_returns_none() {
        assert_eq!(end_date(NaiveDate::MAX), None);
    }
}
