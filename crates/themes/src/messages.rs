//! The fixed texts of the guest page, one file per language. A text that is
//! missing or unknown in one of them fails the tests.

use serde::Deserialize;
use std::sync::LazyLock;
use suraluna_core::invitations::language::Language;

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Messages {
    /// The `og:locale` of the language.
    pub locale: String,
    pub title: String,
    pub description: String,
    pub kicker: String,
    pub open: String,
    pub day_heading: String,
    pub greeting_heading: String,
    pub greeting: String,
    pub couple_heading: String,
    pub groom_role: String,
    pub bride_role: String,
    pub events_heading: String,
    pub map_button: String,
    pub thanks_heading: String,
    pub thanks: String,
    pub made_with: String,
    pub countdown: String,
    pub days: String,
    pub hours: String,
    pub minutes: String,
    pub seconds: String,
    /// Monday first.
    pub weekdays: [String; 7],
    pub months: [String; 12],
    pub date: String,
    pub time: String,
    pub time_range: String,
    pub time_open: String,
    pub closed_title: String,
    pub closed: String,
    pub failed: String,
    pub not_found: String,
}

// None only for a file the tests would have refused.
static ID: LazyLock<Option<Messages>> =
    LazyLock::new(|| serde_json::from_str(include_str!("messages/id.json")).ok());
static EN: LazyLock<Option<Messages>> =
    LazyLock::new(|| serde_json::from_str(include_str!("messages/en.json")).ok());

pub fn messages(language: Language) -> Option<&'static Messages> {
    match language {
        Language::Id => ID.as_ref(),
        Language::En => EN.as_ref(),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn every_language_has_every_text() {
        for language in [Language::Id, Language::En] {
            assert!(messages(language).is_some(), "{language:?}");
        }
    }

    #[test]
    fn no_text_is_empty_and_both_languages_take_the_same_values() {
        let read = |file: &str| {
            let value: serde_json::Map<String, serde_json::Value> =
                serde_json::from_str(file).unwrap();
            value
        };
        let id = read(include_str!("messages/id.json"));
        let en = read(include_str!("messages/en.json"));
        let placeholders = |value: &serde_json::Value| {
            let text = value.to_string();
            let mut names: Vec<String> = text
                .split('{')
                .skip(1)
                .filter_map(|part| part.split_once('}'))
                .map(|(name, _)| name.to_owned())
                .collect();
            names.sort();
            names
        };
        for (key, value) in &id {
            assert!(!value.to_string().contains("\"\""), "{key}");
            assert!(!en[key].to_string().contains("\"\""), "{key}");
            assert_eq!(placeholders(value), placeholders(&en[key]), "{key}");
        }
    }
}
