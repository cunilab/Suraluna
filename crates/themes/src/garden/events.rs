//! The events with their places and map buttons.

use crate::invitations::calendar::parse_date;
use crate::invitations::wedding::{event::Event, map_link::map_search_link, zone::Zone};
use crate::themes::dates::{long_date, time_range};
use crate::themes::html::escape;
use crate::themes::messages::Messages;

/// Two events of the same day and place share one place block.
pub(super) fn events(
    messages: &Messages,
    first: &Event,
    second: Option<&Event>,
    zone: Zone,
) -> Option<String> {
    let heading = |event, with_date| heading(messages, event, zone, with_date);
    let Some(second) = second else {
        return Some(heading(first, false)? + &venue(messages, first));
    };
    let together = (&first.date, &first.place, &first.address, &first.map)
        == (&second.date, &second.place, &second.address, &second.map);
    Some(if together {
        heading(first, false)? + &heading(second, false)? + &venue(messages, first)
    } else {
        [first, second]
            .into_iter()
            .map(|event| {
                Some(format!(
                    "<div class=\"venue\">\n{}{}\n</div>",
                    heading(event, true)?,
                    venue(messages, event)
                ))
            })
            .collect::<Option<Vec<_>>>()?
            .join("\n")
    })
}

fn heading(messages: &Messages, event: &Event, zone: Zone, with_date: bool) -> Option<String> {
    let date = if with_date {
        let date = long_date(messages, parse_date(&event.date)?)?;
        format!("{}<br>", escape(&date))
    } else {
        String::new()
    };
    Some(format!(
        "<div class=\"ev\"><h3>{}</h3><p>{date}{}</p></div>\n",
        escape(&event.name),
        escape(&time_range(messages, event, zone)?)
    ))
}

fn venue(messages: &Messages, event: &Event) -> String {
    let link = if event.map.is_empty() {
        map_search_link(&event.place, &event.address)
    } else {
        event.map.clone()
    };
    format!(
        "<p class=\"place\">{place}</p>\n<p class=\"addr\">{}</p>\n<svg class=\"map\" viewBox=\"0 0 318 150\" aria-hidden=\"true\"><use href=\"#map\"/></svg>\n<a class=\"btn\" href=\"{}\" target=\"_blank\" rel=\"noopener noreferrer\">{}<span class=\"sr\"> {place}</span></a>",
        escape(&event.address).replace('\n', "<br>"),
        escape(&link),
        escape(&messages.map_button),
        place = escape(&event.place),
    )
}
