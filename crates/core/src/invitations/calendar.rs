//! Days and times. Every rule of an invitation's life counts days in Jakarta.

use chrono::{DateTime, Datelike, NaiveDate, TimeDelta};

const YEARS: std::ops::RangeInclusive<i32> = 2025..=2100;

/// Jakarta has no daylight saving time.
pub const JAKARTA_OFFSET_HOURS: i64 = 7;

pub fn jakarta_day(unix_ms: i64) -> Option<NaiveDate> {
    Some(
        DateTime::from_timestamp_millis(unix_ms)?
            .naive_utc()
            .checked_add_signed(TimeDelta::hours(JAKARTA_OFFSET_HOURS))?
            .date(),
    )
}

/// `YYYY-MM-DD` inside the supported years.
pub fn parse_date(value: &str) -> Option<NaiveDate> {
    let shape = value.len() == 10
        && value.bytes().enumerate().all(|(index, byte)| match index {
            4 | 7 => byte == b'-',
            _ => byte.is_ascii_digit(),
        });
    let date = value.parse::<NaiveDate>().ok().filter(|_| shape)?;
    YEARS.contains(&date.year()).then_some(date)
}

/// `HH:MM` on a 24 hour clock, as minutes after midnight.
pub fn parse_time(value: &str) -> Option<u32> {
    let (hour, minute) = value.split_once(':')?;
    let two_digits = |part: &str| part.len() == 2 && part.bytes().all(|byte| byte.is_ascii_digit());
    if !two_digits(hour) || !two_digits(minute) {
        return None;
    }
    let (hour, minute) = (hour.parse::<u32>().ok()?, minute.parse::<u32>().ok()?);
    (hour < 24 && minute < 60).then_some(hour * 60 + minute)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn dates_and_times_have_one_exact_shape() {
        for date in [
            "2027-6-12",
            "12-06-2027",
            "2027-02-29",
            "2027-06-12T00:00",
            "+2027-06-12",
            "2024-12-31",
            "2101-01-01",
        ] {
            assert_eq!(parse_date(date), None, "{date}");
        }
        assert!(parse_date("2028-02-29").is_some());
        for time in ["9:00", "24:00", "09:60", "09.00", "09:00:00", "+9:00"] {
            assert_eq!(parse_time(time), None, "{time}");
        }
        assert_eq!(parse_time("00:00"), Some(0));
        assert_eq!(parse_time("23:59"), Some(1439));
    }
}
