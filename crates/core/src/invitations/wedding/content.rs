//! What a couple types for their page, and the rules every field must meet.

use chrono::{Datelike, NaiveDate};
use serde::{Deserialize, Serialize};
use url::Url;

pub const CALL_NAME_MAX: usize = 30;
pub const FULL_NAME_MAX: usize = 60;
pub const NAME_WORD_MAX: usize = 24;
pub const PARENTS_MAX: usize = 120;
pub const EVENT_NAME_MAX: usize = 40;
pub const PLACE_MAX: usize = 60;
pub const LOCATION_MAX: usize = 200;
pub const LOCATION_LINES_MAX: usize = 4;
pub const MAP_MAX: usize = 500;
const YEARS: std::ops::RangeInclusive<i32> = 2025..=2100;

const REQUIRED: &str = "Isi bagian ini.";
const FORBIDDEN: &str = "Ada karakter yang tidak bisa dipakai. Ketik ulang bagian ini.";
const ONE_LINE: &str = "Tulis dalam satu baris.";
const BAD_DATE: &str = "Pilih tanggal yang benar.";
const BAD_TIME: &str = "Pilih jam yang benar.";
const END_BEFORE_START: &str = "Jam selesai harus setelah jam mulai, atau kosongkan.";
const BAD_MAP: &str = "Pakai tautan Google Maps yang diawali https://, atau kosongkan.";

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Person {
    pub call: String,
    pub full: String,
    pub parents: String,
}

#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Event {
    pub name: String,
    pub date: String,
    pub start: String,
    pub end: String,
    pub place: String,
    pub address: String,
    pub map: String,
}

#[derive(Clone, Copy, Debug, Serialize, Deserialize)]
#[allow(clippy::upper_case_acronyms)]
pub enum Zone {
    WIB,
    WITA,
    WIT,
}

impl Zone {
    pub fn offset_hours(self) -> i64 {
        match self {
            Self::WIB => 7,
            Self::WITA => 8,
            Self::WIT => 9,
        }
    }

    pub fn label(self) -> &'static str {
        match self {
            Self::WIB => "WIB",
            Self::WITA => "WITA",
            Self::WIT => "WIT",
        }
    }
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Content {
    pub groom: Person,
    pub bride: Person,
    pub zone: Zone,
    pub first: Event,
    pub second: Option<Event>,
}

/// The field is a path such as `first.date`, used by the form to show the message.
#[derive(Debug, PartialEq, Serialize)]
pub struct FieldError {
    pub field: String,
    pub message: String,
}

impl Content {
    /// Trims every field and returns all problems. Nothing else is changed,
    /// except that a map link is rewritten the way a browser would read it.
    pub fn check(&mut self) -> Vec<FieldError> {
        let mut errors = Vec::new();
        for (key, person) in [("groom", &mut self.groom), ("bride", &mut self.bride)] {
            let mut check = Checker::new(key, &mut errors);
            check.text("call", &mut person.call, CALL_NAME_MAX, true);
            check.text("full", &mut person.full, FULL_NAME_MAX, true);
            check.words("call", &person.call);
            check.words("full", &person.full);
            check.text("parents", &mut person.parents, PARENTS_MAX, false);
        }
        check_event("first", &mut self.first, &mut errors);
        if let Some(second) = &mut self.second {
            check_event("second", second, &mut errors);
        }
        errors
    }
}

fn check_event(key: &str, event: &mut Event, errors: &mut Vec<FieldError>) {
    let mut check = Checker::new(key, errors);
    check.text("name", &mut event.name, EVENT_NAME_MAX, true);
    check.text("place", &mut event.place, PLACE_MAX, true);

    event.address = event.address.replace("\r\n", "\n");
    check.lines("address", &mut event.address, LOCATION_MAX);

    if event.date.is_empty() {
        check.fail("date", REQUIRED);
    } else if parse_date(&event.date).is_none() {
        check.fail("date", BAD_DATE);
    }
    let start = parse_time(&event.start);
    if event.start.is_empty() {
        check.fail("start", REQUIRED);
    } else if start.is_none() {
        check.fail("start", BAD_TIME);
    }
    if !event.end.is_empty() {
        match parse_time(&event.end) {
            None => check.fail("end", BAD_TIME),
            Some(end) if start.is_some_and(|start| end <= start) => {
                check.fail("end", END_BEFORE_START)
            }
            Some(_) => {}
        }
    }

    if check.text("map", &mut event.map, MAP_MAX, false) && !event.map.is_empty() {
        match google_maps_link(&event.map) {
            Some(link) if link.chars().count() <= MAP_MAX => event.map = link,
            _ => check.fail("map", BAD_MAP),
        }
    }
}

struct Checker<'a> {
    prefix: &'a str,
    errors: &'a mut Vec<FieldError>,
}

impl<'a> Checker<'a> {
    fn new(prefix: &'a str, errors: &'a mut Vec<FieldError>) -> Self {
        Self { prefix, errors }
    }

    fn fail(&mut self, field: &str, message: impl Into<String>) {
        let field = format!("{}.{field}", self.prefix);
        // One message per field is enough.
        if !self.errors.iter().any(|error| error.field == field) {
            self.errors.push(FieldError {
                field,
                message: message.into(),
            });
        }
    }

    fn text(&mut self, field: &str, value: &mut String, max: usize, required: bool) -> bool {
        trim(value);
        let message = if value.contains(['\n', '\r']) {
            ONE_LINE.into()
        } else if value.chars().any(is_forbidden) {
            FORBIDDEN.into()
        } else if required && value.is_empty() {
            REQUIRED.into()
        } else if value.chars().count() > max {
            too_long(max)
        } else {
            return true;
        };
        self.fail(field, message);
        false
    }

    /// Required text that may have a few lines.
    fn lines(&mut self, field: &str, value: &mut String, max: usize) {
        trim(value);
        if value.chars().any(|c| c != '\n' && is_forbidden(c)) {
            self.fail(field, FORBIDDEN);
        } else if value.is_empty() {
            self.fail(field, REQUIRED);
        } else if value.chars().count() > max {
            self.fail(field, too_long(max));
        } else if value.split('\n').count() > LOCATION_LINES_MAX {
            self.fail(field, format!("Paling banyak {LOCATION_LINES_MAX} baris."));
        }
    }

    /// A name never breaks inside a word, so one word must stay readable.
    fn words(&mut self, field: &str, value: &str) {
        if value
            .split_whitespace()
            .any(|word| word.chars().count() > NAME_WORD_MAX)
        {
            self.fail(
                field,
                format!("Satu kata paling panjang {NAME_WORD_MAX} karakter."),
            );
        }
    }
}

fn too_long(max: usize) -> String {
    format!("Paling banyak {max} karakter.")
}

fn trim(value: &mut String) {
    let trimmed = value.trim();
    if trimmed.len() != value.len() {
        *value = trimmed.to_owned();
    }
}

/// Control characters and characters that are invisible or change the reading
/// direction. The joiners U+200C and U+200D stay allowed for emoji and scripts.
pub fn is_forbidden(c: char) -> bool {
    c.is_control()
        || matches!(c,
            '\u{00ad}'
            | '\u{034f}'
            | '\u{061c}'
            | '\u{115f}'
            | '\u{1160}'
            | '\u{180e}'
            | '\u{200b}'
            | '\u{200e}'
            | '\u{200f}'
            | '\u{2028}'..='\u{202e}'
            | '\u{2060}'..='\u{206f}'
            | '\u{3164}'
            | '\u{feff}'
            | '\u{ffa0}'
            | '\u{fff9}'..='\u{fffb}'
            | '\u{e0000}'..='\u{e007f}')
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

/// An https link to Google Maps, rewritten in the form a browser reads it.
pub fn google_maps_link(value: &str) -> Option<String> {
    // The URL parser removes or repairs these silently. Refuse them instead.
    if value
        .chars()
        .any(|c| c.is_whitespace() || matches!(c, '\\' | '"' | '<' | '>' | '`'))
    {
        return None;
    }
    let url = Url::parse(value).ok()?;
    if url.scheme() != "https"
        || !url.username().is_empty()
        || url.password().is_some()
        || url.port().is_some()
    {
        return None;
    }
    let path = url.path();
    let maps_path = path == "/maps" || path.starts_with("/maps/");
    let allowed = match url.host_str()? {
        "maps.app.goo.gl" => path.len() > 1,
        "goo.gl" => path.starts_with("/maps/"),
        "google.com" | "www.google.com" | "google.co.id" | "www.google.co.id" => maps_path,
        "maps.google.com" | "maps.google.co.id" => path == "/" || maps_path,
        _ => false,
    };
    allowed.then(|| url.into())
}

/// The link used when the couple gives none: a search for the place.
pub fn map_search_link(place: &str, address: &str) -> String {
    let mut url = String::from("https://www.google.com/maps/search/?api=1&query=");
    let query = format!("{place}, {}", address.replace('\n', " "));
    url.extend(url::form_urlencoded::byte_serialize(query.as_bytes()));
    url
}

#[cfg(test)]
pub(crate) mod tests {
    use super::*;

    pub(crate) fn content() -> Content {
        let person = |call: &str, full: &str| Person {
            call: call.into(),
            full: full.into(),
            parents: "Putra pertama dari Bapak Hendra & Ibu Maya".into(),
        };
        Content {
            groom: person("Raka", "Raka Aditya Pranata"),
            bride: person("Nadia", "Nadia Kirana Putri"),
            zone: Zone::WIB,
            first: Event {
                name: "Akad Nikah".into(),
                date: "2027-06-12".into(),
                start: "09:00".into(),
                end: "10:00".into(),
                place: "Balai Kirana Wening".into(),
                address: "Jalan Taman Kirana No. 12\nBandung".into(),
                map: String::new(),
            },
            second: None,
        }
    }

    type Field = (&'static str, fn(&mut Content) -> &mut String, usize);

    fn second(content: &mut Content) -> &mut Event {
        if content.second.is_none() {
            content.second = Some(content.first.clone());
        }
        content.second.as_mut().unwrap()
    }

    const TEXT_FIELDS: [Field; 16] = [
        ("groom.call", |c| &mut c.groom.call, CALL_NAME_MAX),
        ("groom.full", |c| &mut c.groom.full, FULL_NAME_MAX),
        ("groom.parents", |c| &mut c.groom.parents, PARENTS_MAX),
        ("bride.call", |c| &mut c.bride.call, CALL_NAME_MAX),
        ("bride.full", |c| &mut c.bride.full, FULL_NAME_MAX),
        ("bride.parents", |c| &mut c.bride.parents, PARENTS_MAX),
        ("first.name", |c| &mut c.first.name, EVENT_NAME_MAX),
        ("first.place", |c| &mut c.first.place, PLACE_MAX),
        ("first.address", |c| &mut c.first.address, LOCATION_MAX),
        ("first.date", |c| &mut c.first.date, 10),
        ("first.start", |c| &mut c.first.start, 5),
        ("first.end", |c| &mut c.first.end, 5),
        ("second.name", |c| &mut second(c).name, EVENT_NAME_MAX),
        ("second.place", |c| &mut second(c).place, PLACE_MAX),
        ("second.address", |c| &mut second(c).address, LOCATION_MAX),
        ("second.date", |c| &mut second(c).date, 10),
    ];

    fn fields(content: &mut Content) -> Vec<String> {
        content.check().into_iter().map(|e| e.field).collect()
    }

    /// Words of four letters, so only the total length is tested.
    fn text(length: usize) -> String {
        "é".repeat(4)
            .chars()
            .chain([' '])
            .cycle()
            .take(length - 1)
            .chain(['é'])
            .collect()
    }

    #[test]
    fn a_complete_page_passes() {
        assert_eq!(content().check(), []);
    }

    #[test]
    fn every_text_field_has_a_limit_in_characters() {
        for (name, field, max) in TEXT_FIELDS {
            if name.ends_with("date") || name.ends_with("start") || name.ends_with("end") {
                continue;
            }
            let mut page = content();
            *field(&mut page) = text(max);
            assert_eq!(fields(&mut page), Vec::<String>::new(), "{name} at {max}");
            *field(&mut page) = text(max + 1);
            assert_eq!(fields(&mut page), [name], "{name} over {max}");
        }
    }

    #[test]
    fn required_fields_cannot_be_empty_or_blank() {
        for (name, field, _) in TEXT_FIELDS {
            if name.ends_with("parents") || name.ends_with("end") {
                continue;
            }
            for blank in ["", "   "] {
                let mut page = content();
                *field(&mut page) = blank.into();
                assert_eq!(fields(&mut page), [name]);
            }
        }
    }

    #[test]
    fn optional_fields_can_be_empty_and_are_trimmed() {
        let mut page = content();
        page.groom.parents = "  ".into();
        page.first.end = String::new();
        page.bride.call = "  Nadia  ".into();
        assert_eq!(page.check(), []);
        assert_eq!(page.groom.parents, "");
        assert_eq!(page.bride.call, "Nadia");
    }

    #[test]
    fn control_and_direction_characters_are_refused_in_every_field() {
        for (name, field, _) in TEXT_FIELDS {
            for bad in [
                '\0', '\u{1b}', '\u{200b}', '\u{200f}', '\u{202e}', '\u{2066}',
            ] {
                let mut page = content();
                let value = field(&mut page);
                if value.is_empty() {
                    value.push('a');
                }
                value.insert(1, bad);
                assert_eq!(fields(&mut page), [name], "{name} with {bad:?}");
            }
        }
        let mut page = content();
        page.first.map = "https://maps.google.com/\u{202e}".into();
        assert_eq!(fields(&mut page), ["first.map"]);
        let mut page = content();
        page.groom.call = "Raka 👨\u{200d}👩".into();
        assert_eq!(page.check(), []);
    }

    #[test]
    fn line_breaks_are_only_kept_in_the_place_address() {
        for (name, field, _) in TEXT_FIELDS {
            let mut page = content();
            let value = field(&mut page);
            if value.is_empty() {
                value.push_str("ab");
            }
            value.insert(1, '\n');
            let expected: &[&str] = if name.ends_with(".address") {
                &[]
            } else {
                &[name]
            };
            assert_eq!(fields(&mut page), expected, "{name}");
        }
        let mut page = content();
        page.first.address = "a\r\nb\r\nc\r\nd".into();
        assert_eq!(page.check(), []);
        assert_eq!(page.first.address, "a\nb\nc\nd");
        page.first.address.push_str("\ne");
        assert_eq!(fields(&mut page), ["first.address"]);
    }

    #[test]
    fn one_name_word_has_a_limit() {
        let mut page = content();
        page.groom.call = "a".repeat(NAME_WORD_MAX);
        page.groom.full = format!("{} b", "a".repeat(NAME_WORD_MAX));
        assert_eq!(page.check(), []);
        page.groom.call.push('a');
        page.groom.full.insert(0, 'a');
        assert_eq!(fields(&mut page), ["groom.call", "groom.full"]);
    }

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

        let mut page = content();
        page.first.end = "09:00".into();
        assert_eq!(fields(&mut page), ["first.end"]);
    }

    #[test]
    fn only_https_google_maps_links_pass() {
        for link in [
            "https://maps.app.goo.gl/AbC123",
            "https://goo.gl/maps/AbC123",
            "https://www.google.com/maps/place/Bandung/@-6.9,107.6,12z",
            "https://google.co.id/maps?q=bandung",
            "https://maps.google.com/?q=-6.9,107.6",
            "https://www.google.com:443/maps",
        ] {
            assert!(google_maps_link(link).is_some(), "{link}");
        }
        for link in [
            "http://maps.app.goo.gl/AbC123",
            "javascript:alert(1)",
            "data:text/html,<script>alert(1)</script>",
            "//maps.app.goo.gl/AbC123",
            "maps.app.goo.gl/AbC123",
            "https://maps.app.goo.gl/",
            "https://goo.gl/AbC123",
            "https://www.google.com/url?q=https://example.com",
            "https://maps.google.com/url?q=https://example.com",
            "https://www.google.com/maps/../url?q=x",
            "https://www.google.com/mapsevil",
            "https://google.com.example.com/maps",
            "https://example.com/maps",
            "https://maps.google.com@example.com/",
            "https://user:pass@maps.google.com/",
            "https://maps.google.com:8443/",
            "https://maps.google.com\\@example.com",
            "https://maps.google.com/\"onmouseover=alert(1)",
            "https://maps.google.com/<script>",
            "https://maps.google.com/a b",
        ] {
            assert_eq!(google_maps_link(link), None, "{link}");
            let mut page = content();
            page.first.map = link.into();
            assert_eq!(fields(&mut page), ["first.map"], "{link}");
        }
    }

    #[test]
    fn a_search_link_keeps_the_typed_text_inside_the_query() {
        assert_eq!(
            map_search_link("Aula A & B", "Jalan 1\n\"Kota\" #2"),
            "https://www.google.com/maps/search/?api=1&query=Aula+A+%26+B%2C+Jalan+1+%22Kota%22+%232"
        );
    }
}
