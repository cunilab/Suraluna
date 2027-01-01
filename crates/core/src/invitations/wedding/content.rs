//! The content of a wedding invitation and the rules every field must meet.

use super::event::Event;
use super::person::Person;
use super::zone::Zone;
use crate::invitations::field_error::FieldError;
use crate::invitations::language::Language;
use serde::{Deserialize, Serialize};

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct WeddingContent {
    /// The language of the fixed texts around what the couple typed.
    #[serde(default)]
    pub language: Language,
    pub groom: Person,
    pub bride: Person,
    pub zone: Zone,
    pub first: Event,
    pub second: Option<Event>,
}

impl WeddingContent {
    /// Trims every field and returns all problems. Nothing else is changed,
    /// except that a map link is rewritten the way a browser would read it.
    pub fn check(&mut self) -> Vec<FieldError> {
        let mut errors = Vec::new();
        self.groom.check("groom", &mut errors);
        self.bride.check("bride", &mut errors);
        self.first.check("first", &mut errors);
        if let Some(second) = &mut self.second {
            second.check("second", &mut errors);
        }
        errors
    }
}

#[cfg(test)]
pub(crate) mod tests {
    use super::*;
    use crate::invitations::field_error::ErrorCode;
    use crate::invitations::wedding::event::{EVENT_NAME_MAX, LOCATION_MAX, PLACE_MAX};
    use crate::invitations::wedding::person::{
        CALL_NAME_MAX, FULL_NAME_MAX, NAME_WORD_MAX, PARENTS_MAX,
    };

    pub(crate) fn content() -> WeddingContent {
        let person = |call: &str, full: &str| Person {
            call: call.into(),
            full: full.into(),
            parents: "Putra pertama dari Bapak Hendra & Ibu Maya".into(),
        };
        WeddingContent {
            language: Language::Id,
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

    type Field = (&'static str, fn(&mut WeddingContent) -> &mut String, usize);

    fn second(content: &mut WeddingContent) -> &mut Event {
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

    pub(crate) fn fields(content: &mut WeddingContent) -> Vec<String> {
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
    fn a_complete_invitation_passes() {
        assert_eq!(content().check(), []);
    }

    #[test]
    fn every_text_field_has_a_limit_in_characters() {
        for (name, field, max) in TEXT_FIELDS {
            if name.ends_with("date") || name.ends_with("start") || name.ends_with("end") {
                continue;
            }
            let mut typed = content();
            *field(&mut typed) = text(max);
            assert_eq!(fields(&mut typed), Vec::<String>::new(), "{name} at {max}");
            *field(&mut typed) = text(max + 1);
            assert_eq!(fields(&mut typed), [name], "{name} over {max}");
        }
    }

    #[test]
    fn required_fields_cannot_be_empty_or_blank() {
        for (name, field, _) in TEXT_FIELDS {
            if name.ends_with("parents") || name.ends_with("end") {
                continue;
            }
            for blank in ["", "   "] {
                let mut typed = content();
                *field(&mut typed) = blank.into();
                assert_eq!(fields(&mut typed), [name]);
            }
        }
    }

    #[test]
    fn optional_fields_can_be_empty_and_are_trimmed() {
        let mut typed = content();
        typed.groom.parents = "  ".into();
        typed.first.end = String::new();
        typed.bride.call = "  Nadia  ".into();
        assert_eq!(typed.check(), []);
        assert_eq!(typed.groom.parents, "");
        assert_eq!(typed.bride.call, "Nadia");
    }

    #[test]
    fn control_and_direction_characters_are_refused_in_every_field() {
        for (name, field, _) in TEXT_FIELDS {
            for bad in [
                '\0', '\u{1b}', '\u{200b}', '\u{200f}', '\u{202e}', '\u{2066}',
            ] {
                let mut typed = content();
                let value = field(&mut typed);
                if value.is_empty() {
                    value.push('a');
                }
                value.insert(1, bad);
                assert_eq!(fields(&mut typed), [name], "{name} with {bad:?}");
            }
        }
        let mut typed = content();
        typed.first.map = "https://maps.google.com/\u{202e}".into();
        assert_eq!(fields(&mut typed), ["first.map"]);
        let mut typed = content();
        typed.groom.call = "Raka 👨\u{200d}👩".into();
        assert_eq!(typed.check(), []);
    }

    #[test]
    fn line_breaks_are_only_kept_in_the_place_address() {
        for (name, field, _) in TEXT_FIELDS {
            let mut typed = content();
            let value = field(&mut typed);
            if value.is_empty() {
                value.push_str("ab");
            }
            value.insert(1, '\n');
            let expected: &[&str] = if name.ends_with(".address") {
                &[]
            } else {
                &[name]
            };
            assert_eq!(fields(&mut typed), expected, "{name}");
        }
        let mut typed = content();
        typed.first.address = "a\r\nb\r\nc\r\nd".into();
        assert_eq!(typed.check(), []);
        assert_eq!(typed.first.address, "a\nb\nc\nd");
        typed.first.address.push_str("\ne");
        assert_eq!(fields(&mut typed), ["first.address"]);
    }

    #[test]
    fn one_name_word_has_a_limit() {
        let mut typed = content();
        typed.groom.call = "a".repeat(NAME_WORD_MAX);
        typed.groom.full = format!("{} b", "a".repeat(NAME_WORD_MAX));
        assert_eq!(typed.check(), []);
        typed.groom.call.push('a');
        typed.groom.full.insert(0, 'a');
        assert_eq!(fields(&mut typed), ["groom.call", "groom.full"]);
    }

    #[test]
    fn an_end_before_the_start_is_the_next_day() {
        let mut typed = content();
        typed.first.start = "19:00".into();
        typed.first.end = "00:30".into();
        assert_eq!(typed.check(), []);
        typed.first.end = "19:00".into();
        assert_eq!(
            typed.check(),
            [FieldError {
                field: "first.end".into(),
                code: ErrorCode::EndEqualsStart,
                max: None,
            }]
        );
    }

    #[test]
    fn a_limit_is_told_with_its_code() {
        let mut typed = content();
        typed.groom.call = "a".repeat(CALL_NAME_MAX + 1);
        let errors = typed.check();
        assert_eq!(errors[0].code, ErrorCode::TooLong);
        assert_eq!(errors[0].max, Some(CALL_NAME_MAX));
        assert_eq!(
            serde_json::to_value(&errors[0]).unwrap(),
            serde_json::json!({ "code": "too_long", "max": 30 })
        );
    }

    #[test]
    fn content_without_a_language_is_indonesian() {
        let mut value = serde_json::to_value(content()).unwrap();
        assert_eq!(value["language"], "id");
        value.as_object_mut().unwrap().remove("language");
        let read: WeddingContent = serde_json::from_value(value).unwrap();
        assert_eq!(read.language, Language::Id);
    }
}
