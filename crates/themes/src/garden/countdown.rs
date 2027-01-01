//! The time left until the first event starts.

use crate::invitations::calendar::parse_time;
use crate::invitations::wedding::zone::Zone;
use crate::themes::html::escape;
use crate::themes::messages::Messages;
use chrono::NaiveDate;

/// Empty once the event has started. A preview runs no script, so its numbers
/// are those of the moment it was made.
pub(super) fn countdown(
    messages: &Messages,
    date: NaiveDate,
    start: &str,
    zone: Zone,
    now_ms: i64,
    preview: bool,
) -> Option<String> {
    let minutes = parse_time(start)?;
    let local = date.and_hms_opt(minutes / 60, minutes % 60, 0)?;
    let start_ms = local.and_utc().timestamp_millis() - zone.offset_hours() * 3_600_000;
    let left = (start_ms - now_ms) / 1000;
    if left <= 0 {
        return Some(String::new());
    }
    let values = [left / 86_400, left / 3600 % 24, left / 60 % 60, left % 60];
    let units = [
        &messages.days,
        &messages.hours,
        &messages.minutes,
        &messages.seconds,
    ];
    let cells: String = values
        .iter()
        .zip(units)
        .map(|(value, unit)| format!("<p><b>{value:02}</b><small>{}</small></p>", escape(unit)))
        .collect();
    // Without a script the numbers would stand still, so the page keeps them hidden.
    let live = if preview {
        String::new()
    } else {
        format!(
            " data-until=\"{date}T{:02}:{:02}:00+{:02}:00\" hidden",
            minutes / 60,
            minutes % 60,
            zone.offset_hours()
        )
    };
    Some(format!(
        "\n<div class=\"count\" role=\"timer\" aria-label=\"{}\"{live}>{cells}</div>",
        escape(&messages.countdown)
    ))
}
