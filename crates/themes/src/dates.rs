//! Days and times as guests read them, in the language of the invitation.

use super::html::format;
use super::messages::Messages;
use chrono::{Datelike, NaiveDate};
use suraluna_core::invitations::wedding::{event::Event, zone::Zone};

pub(crate) fn day_name(messages: &Messages, date: NaiveDate) -> &str {
    &messages.weekdays[date.weekday().num_days_from_monday() as usize]
}

pub(crate) fn month_name(messages: &Messages, date: NaiveDate) -> &str {
    &messages.months[date.month0() as usize]
}

/// For example "Sabtu, 12 Juni 2027".
pub(crate) fn long_date(messages: &Messages, date: NaiveDate) -> Option<String> {
    format(
        &messages.date,
        &[
            ("weekday", day_name(messages, date)),
            ("day", &date.day().to_string()),
            ("month", month_name(messages, date)),
            ("year", &date.year().to_string()),
        ],
    )
}

/// `HH:MM` as the language writes it.
fn clock(messages: &Messages, value: &str) -> Option<String> {
    let (hour, minute) = value.split_once(':')?;
    format(&messages.time, &[("hour", hour), ("minute", minute)])
}

pub(crate) fn time_range(messages: &Messages, event: &Event, zone: Zone) -> Option<String> {
    let start = clock(messages, &event.start)?;
    let zone = zone.label();
    if event.end.is_empty() {
        format(&messages.time_open, &[("start", &start), ("zone", zone)])
    } else {
        format(
            &messages.time_range,
            &[
                ("start", &start),
                ("end", &clock(messages, &event.end)?),
                ("zone", zone),
            ],
        )
    }
}
