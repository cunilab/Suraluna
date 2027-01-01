pub mod address;
pub mod content;
pub mod guest;

use chrono::{DateTime, Days, Months, NaiveDate, TimeDelta};

pub const PRICE_IDR: u32 = 149_000;
pub const ACCESS_MONTHS: u32 = 3;
const KEEP_DAYS: u64 = 30;

pub fn jakarta_day(unix_ms: i64) -> Option<NaiveDate> {
    Some(
        DateTime::from_timestamp_millis(unix_ms)?
            .naive_utc()
            .checked_add_signed(TimeDelta::hours(7))?
            .date(),
    )
}

/// The last day from which 30 whole subsequent calendar days have passed.
pub fn deletion_cutoff(today: NaiveDate) -> Option<NaiveDate> {
    today.checked_sub_days(Days::new(KEEP_DAYS + 1))
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum PageState {
    Draft,
    Online { end_date: NaiveDate },
    Closed,
    Deleted,
}

pub struct PageDates {
    pub last_changed_on: NaiveDate,
    pub end_date: Option<NaiveDate>,
}

impl PageDates {
    pub fn state_on(&self, today: NaiveDate) -> PageState {
        let last_day = self.end_date.unwrap_or(self.last_changed_on);
        if deletion_cutoff(today).is_some_and(|cutoff| last_day <= cutoff) {
            return PageState::Deleted;
        }
        match self.end_date {
            None => PageState::Draft,
            Some(end_date) if today <= end_date => PageState::Online { end_date },
            Some(_) => PageState::Closed,
        }
    }
}

impl PageState {
    pub fn paid_through(self, confirmed_on: NaiveDate) -> Option<NaiveDate> {
        match self {
            Self::Draft | Self::Closed => end_date(confirmed_on),
            Self::Online { end_date: current } => end_date(current),
            Self::Deleted => None,
        }
    }
}

/// Adds calendar months and clamps the day to the last day of a shorter month.
/// Returns None if the resulting date is outside the supported range.
pub fn end_date(start: NaiveDate) -> Option<NaiveDate> {
    start.checked_add_months(Months::new(ACCESS_MONTHS))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn day(month: u32, day: u32) -> NaiveDate {
        NaiveDate::from_ymd_opt(2026, month, day).unwrap()
    }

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

    #[test]
    fn online_through_the_last_second_of_the_jakarta_end_date() {
        let page = PageDates {
            last_changed_on: day(7, 15),
            end_date: Some(day(10, 15)),
        };
        let last_second = day(10, 15)
            .and_hms_opt(16, 59, 59)
            .unwrap()
            .and_utc()
            .timestamp_millis();
        let last_online_day = jakarta_day(last_second).unwrap();
        let first_closed_day = jakarta_day(last_second + 1000).unwrap();
        assert_eq!(last_online_day, day(10, 15));
        assert_eq!(first_closed_day, day(10, 16));
        assert_eq!(
            page.state_on(last_online_day),
            PageState::Online {
                end_date: day(10, 15)
            }
        );
        assert_eq!(page.state_on(first_closed_day), PageState::Closed);
    }

    #[test]
    fn thirty_whole_days_after_the_anchor_are_kept() {
        let page = PageDates {
            last_changed_on: day(7, 15),
            end_date: Some(day(10, 15)),
        };
        assert_eq!(page.state_on(day(11, 14)), PageState::Closed);
        assert_eq!(page.state_on(day(11, 15)), PageState::Deleted);

        let draft = PageDates {
            last_changed_on: day(10, 15),
            end_date: None,
        };
        assert_eq!(draft.state_on(day(10, 15)), PageState::Draft);
        assert_eq!(draft.state_on(day(11, 14)), PageState::Draft);
        assert_eq!(draft.state_on(day(11, 15)), PageState::Deleted);
    }

    #[test]
    fn confirming_payment_uses_the_end_date_only_while_online() {
        let mut page = PageDates {
            last_changed_on: day(4, 15),
            end_date: None,
        };
        assert_eq!(
            page.state_on(day(4, 15)).paid_through(day(4, 15)),
            Some(day(7, 15))
        );
        page.end_date = Some(day(7, 15));
        for (confirmed_on, new_end) in [
            (day(7, 1), Some(day(10, 15))),
            (day(7, 15), Some(day(10, 15))),
            (day(7, 16), Some(day(10, 16))),
            (day(8, 14), Some(day(11, 14))),
            (day(8, 15), None),
        ] {
            assert_eq!(
                page.state_on(confirmed_on).paid_through(confirmed_on),
                new_end
            );
        }
    }
}
