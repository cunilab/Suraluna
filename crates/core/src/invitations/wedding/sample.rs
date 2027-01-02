//! An invented wedding that passes every check, for the tests of this and other
//! crates.

use super::content::WeddingContent;
use super::event::Event;
use super::person::Person;
use super::zone::Zone;
use crate::invitations::language::Language;

pub fn content() -> WeddingContent {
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
