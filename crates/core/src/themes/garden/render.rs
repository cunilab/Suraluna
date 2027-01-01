//! The guest page, made from templates/taman. Every character a couple typed
//! reaches the page through [`escape`].

use crate::invitations::wedding::content::{
    Content, Event, Person, Zone, map_search_link, parse_date, parse_time,
};
use chrono::{Datelike, NaiveDate};

const PAGE: &str = include_str!("page.html");
pub const CLOSED_PAGE: &str = include_str!("closed.html");

const COUNTDOWN_SCRIPT: &str = "\n<script src=\"/taman/countdown.js\" defer></script>";
const DAYS: [&str; 7] = [
    "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu", "Minggu",
];
const MONTHS: [&str; 12] = [
    "Januari",
    "Februari",
    "Maret",
    "April",
    "Mei",
    "Juni",
    "Juli",
    "Agustus",
    "September",
    "Oktober",
    "November",
    "Desember",
];
/// The largest `.nN` rule in the stylesheet.
const WIDEST_WORD_EM: u32 = 40;

/// Returns None only for content that did not pass [`Content::check`].
///
/// A preview runs no script, so its countdown is filled in here and its
/// "Buka undangan" link stays inside the frame that shows it.
pub fn render(content: &Content, now_ms: i64, preview: bool) -> Option<String> {
    let Content {
        groom,
        bride,
        zone,
        first,
        second,
    } = content;
    let date = parse_date(&first.date)?;
    let month = format!("{} {}", month_name(date), date.year());
    // Both names get the same size, the one the longest word of either allows.
    let width = width_class(&groom.call).max(width_class(&bride.call));
    let names = format!("{} &amp; {}", escape(&groom.call), escape(&bride.call));
    let title = format!("Undangan Pernikahan {names}");
    let description = format!(
        "Kami, {names}, mengundang Anda ke pernikahan kami pada {}.",
        long_date(date)
    );
    let long = groom.call.chars().count().max(bride.call.chars().count()) > 12;
    let size = if long { " long" } else { "" };
    let countdown = countdown(first, date, *zone, now_ms, preview)?;
    let script = if preview || countdown.is_empty() {
        ""
    } else {
        COUNTDOWN_SCRIPT
    };
    let events = events(first, second.as_ref(), *zone)?;

    fill(PAGE, |name| {
        Some(match name {
            "title" => title.clone(),
            "description" => description.clone(),
            "script" => script.into(),
            "hero_size" | "end_size" => size.into(),
            "groom_call" => name_block(&groom.call, width),
            "bride_call" => name_block(&bride.call, width),
            "date" => long_date(date),
            "open_href" => if preview {
                "about:srcdoc#hari"
            } else {
                "#hari"
            }
            .into(),
            "weekday" => day_name(date).into(),
            "day" => date.day().to_string(),
            "month" => month.clone(),
            "countdown" => countdown.clone(),
            "groom" => person(groom, "Mempelai pria"),
            "bride" => person(bride, "Mempelai wanita"),
            "events" => events.clone(),
            _ => return None,
        })
    })
}

/// One pass, so text that looks like a placeholder is never filled again.
fn fill(template: &str, value: impl Fn(&str) -> Option<String>) -> Option<String> {
    let mut page = String::with_capacity(template.len() + 4096);
    let mut rest = template;
    while let Some((before, after)) = rest.split_once("{{") {
        let (name, after) = after.split_once("}}")?;
        page.push_str(before);
        page.push_str(&value(name)?);
        rest = after;
    }
    page.push_str(rest);
    Some(page)
}

/// Safe for element text and for quoted attribute values.
pub fn escape(text: &str) -> String {
    let mut out = String::with_capacity(text.len());
    for c in text.chars() {
        match c {
            '&' => out.push_str("&amp;"),
            '<' => out.push_str("&lt;"),
            '>' => out.push_str("&gt;"),
            '"' => out.push_str("&quot;"),
            '\'' => out.push_str("&#39;"),
            _ => out.push(c),
        }
    }
    out
}

/// The width of a word in the name lettering, in hundredths of an em: measured
/// widths of the italic letters, rounded up.
fn word_width(word: &str) -> u32 {
    word.chars()
        .map(|c| match c {
            'W' => 85,
            'M' => 76,
            'm' | 'w' => 70,
            'f' | 'i' | 'j' | 'l' | 't' | 'I' | 'J' | '.' | ',' | '\'' | '-' => 33,
            'c' | 'e' | 'r' | 's' | 'z' => 36,
            '0'..='9' => 46,
            c if c.is_lowercase() => 47,
            c if c.is_uppercase() => 68,
            _ => 125,
        })
        .sum()
}

/// The class that holds the width of the longest word of a name.
fn width_class(name: &str) -> u32 {
    name.split_whitespace()
        .map(|word| word_width(word).div_ceil(100))
        .max()
        .unwrap_or(1)
        .clamp(1, WIDEST_WORD_EM)
}

/// Words that cannot break inside.
fn words(name: &str) -> String {
    name.split_whitespace()
        .map(|word| format!("<span class=\"w\">{}</span>", escape(word)))
        .collect::<Vec<_>>()
        .join(" ")
}

fn name_block(name: &str, width: u32) -> String {
    format!("<span class=\"nm n{width}\">{}</span>", words(name))
}

fn person(person: &Person, role: &str) -> String {
    let long = if person.full.chars().count() > 20 {
        " long"
    } else {
        ""
    };
    let mut out = format!(
        "<div class=\"person\">\n<h3 class=\"nm pname{long} n{}\">{}</h3>\n<p class=\"role\">{role}</p>\n",
        width_class(&person.full),
        words(&person.full)
    );
    if !person.parents.is_empty() {
        out.push_str(&format!("<p>{}</p>\n", escape(&person.parents)));
    }
    out.push_str("</div>");
    out
}

fn day_name(date: NaiveDate) -> &'static str {
    DAYS[date.weekday().num_days_from_monday() as usize]
}

fn month_name(date: NaiveDate) -> &'static str {
    MONTHS[date.month0() as usize]
}

/// For example "Sabtu, 12 Juni 2027".
pub fn long_date(date: NaiveDate) -> String {
    format!(
        "{}, {} {} {}",
        day_name(date),
        date.day(),
        month_name(date),
        date.year()
    )
}

fn clock(value: &str) -> String {
    escape(&value.replace(':', "."))
}

fn time_range(event: &Event, zone: Zone) -> String {
    let (start, zone) = (clock(&event.start), zone.label());
    if event.end.is_empty() {
        format!("{start} {zone} – selesai")
    } else {
        format!("{start} – {} {zone}", clock(&event.end))
    }
}

/// Empty once the first event has started.
fn countdown(
    first: &Event,
    date: NaiveDate,
    zone: Zone,
    now_ms: i64,
    preview: bool,
) -> Option<String> {
    let minutes = parse_time(&first.start)?;
    let local = date.and_hms_opt(minutes / 60, minutes % 60, 0)?;
    let start_ms = local.and_utc().timestamp_millis() - zone.offset_hours() * 3_600_000;
    let left = (start_ms - now_ms) / 1000;
    if left <= 0 {
        return Some(String::new());
    }
    let values = [left / 86_400, left / 3600 % 24, left / 60 % 60, left % 60];
    let cells: String = values
        .iter()
        .zip(["hari", "jam", "menit", "detik"])
        .map(|(value, unit)| format!("<p><b>{value:02}</b><small>{unit}</small></p>"))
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
        "\n<div class=\"count\" role=\"timer\" aria-label=\"Hitung mundur\"{live}>{cells}</div>"
    ))
}

fn events(first: &Event, second: Option<&Event>, zone: Zone) -> Option<String> {
    let Some(second) = second else {
        return Some(heading(first, zone, false)? + &venue(first));
    };
    let together = (&first.date, &first.place, &first.address, &first.map)
        == (&second.date, &second.place, &second.address, &second.map);
    Some(if together {
        heading(first, zone, false)? + &heading(second, zone, false)? + &venue(first)
    } else {
        [first, second]
            .into_iter()
            .map(|event| {
                Some(format!(
                    "<div class=\"venue\">\n{}{}\n</div>",
                    heading(event, zone, true)?,
                    venue(event)
                ))
            })
            .collect::<Option<Vec<_>>>()?
            .join("\n")
    })
}

fn heading(event: &Event, zone: Zone, with_date: bool) -> Option<String> {
    let date = if with_date {
        format!("{}<br>", long_date(parse_date(&event.date)?))
    } else {
        String::new()
    };
    Some(format!(
        "<div class=\"ev\"><h3>{}</h3><p>{date}{}</p></div>\n",
        escape(&event.name),
        time_range(event, zone)
    ))
}

fn venue(event: &Event) -> String {
    let link = if event.map.is_empty() {
        map_search_link(&event.place, &event.address)
    } else {
        event.map.clone()
    };
    format!(
        "<p class=\"place\">{place}</p>\n<p class=\"addr\">{}</p>\n<svg class=\"map\" viewBox=\"0 0 318 150\" aria-hidden=\"true\"><use href=\"#map\"/></svg>\n<a class=\"btn\" href=\"{}\" target=\"_blank\" rel=\"noopener noreferrer\">Buka peta<span class=\"sr\"> {place}</span></a>",
        escape(&event.address).replace('\n', "<br>"),
        escape(&link),
        place = escape(&event.place),
    )
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::invitations::wedding::content::tests::content;

    /// 2027-01-01T00:00:00Z
    const NOW: i64 = 1_798_761_600_000;
    const ATTACK: &str = "\"'><script>alert(1)</script><img src=x onerror=a>{{title}}";

    fn page(content: &Content) -> String {
        render(content, NOW, false).unwrap()
    }

    #[test]
    fn the_page_shows_the_wedding() {
        let html = page(&content());
        assert!(html.contains("<title>Undangan Pernikahan Raka &amp; Nadia</title>"));
        assert!(html.contains("pada Sabtu, 12 Juni 2027."));
        assert!(html.contains("<span>Sabtu</span> <b>12</b> <span>Juni 2027</span>"));
        assert!(html.contains("09.00 – 10.00 WIB"));
        assert!(html.contains("data-until=\"2027-06-12T09:00:00+07:00\" hidden"));
        assert!(html.contains("Jalan Taman Kirana No. 12<br>Bandung"));
        assert!(html.contains("https://www.google.com/maps/search/?api=1&amp;query=Balai+Kirana"));
        assert!(!html.contains("{{"));
    }

    #[test]
    fn nothing_a_couple_types_becomes_markup() {
        let mut content = content();
        for person in [&mut content.groom, &mut content.bride] {
            person.call = ATTACK.into();
            person.full = ATTACK.into();
            person.parents = ATTACK.into();
        }
        let event = &mut content.first;
        event.name = ATTACK.into();
        event.end = String::new();
        event.place = ATTACK.into();
        event.address = ATTACK.into();
        let mut second = event.clone();
        second.place = format!("{ATTACK}2");
        content.second = Some(second);
        for html in [page(&content), render(&content, NOW, true).unwrap()] {
            assert_eq!(
                html.matches("<script").count(),
                html.matches("<script src=\"/taman/").count()
            );
            assert!(!html.contains("<img src=x"));
            assert!(!html.contains("\"'>"));
            assert!(html.contains("{{title}}"), "typed braces stay as typed");
        }
    }

    #[test]
    fn a_word_of_a_name_cannot_break() {
        let mut content = content();
        content.groom.call = "Muhammad Rizky Pratama".into();
        content.bride.call = "Anindya Kusumawardhani".into();
        content.bride.full = "Anindya Kusumawardhani".into();
        let html = page(&content);
        assert!(html.contains("names long"));
        assert!(html.contains("<span class=\"w\">Kusumawardhani</span>"));
        assert_eq!(width_class("Raka"), 3);
        assert_eq!(width_class("Anindya Kusumawardhani"), 7);
        assert_eq!(width_class(&"W".repeat(30)), 26);
        assert_eq!(html.matches("<span class=\"nm n7\">").count(), 4);
        assert_eq!(width_class(&"🎉".repeat(60)), WIDEST_WORD_EM);
    }

    #[test]
    fn two_events_share_a_venue_only_when_it_is_the_same_day_and_place() {
        let mut content = content();
        let mut second = content.first.clone();
        second.name = "Resepsi".into();
        second.start = "11:00".into();
        second.end = String::new();
        content.second = Some(second);
        let html = page(&content);
        assert_eq!(html.matches("class=\"place\"").count(), 1);
        assert!(html.contains("11.00 WIB – selesai"));

        content.second.as_mut().unwrap().date = "2027-06-13".into();
        let html = page(&content);
        assert_eq!(html.matches("class=\"place\"").count(), 2);
        assert!(html.contains("Minggu, 13 Juni 2027<br>"));
    }

    #[test]
    fn the_countdown_ends_when_the_first_event_starts_in_its_zone() {
        let mut content = content();
        content.zone = Zone::WIT;
        // 2027-06-12 09:00 in WIT is 00:00 in UTC.
        let start = 1_812_758_400_000;
        let before = render(&content, start - 1000, true).unwrap();
        assert!(before.contains("<b>01</b><small>detik</small>"));
        assert!(!before.contains("<script"));
        assert!(before.contains("about:srcdoc#hari"));
        let after = render(&content, start, false).unwrap();
        assert!(!after.contains("class=\"count\""));
        assert!(!after.contains("<script"));
    }
}
