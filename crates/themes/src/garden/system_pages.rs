//! The pages without an invitation on them: closed, not found, and something
//! went wrong.

use crate::html::{escape, fill};
use crate::messages::{Messages, messages};
use suraluna_core::invitations::language::Language;

const CLOSED: &str = include_str!("closed.html");
const NOTICE: &str = include_str!("notice.html");

/// In the language of the invitation that was closed.
pub fn closed_page(language: Language) -> Option<String> {
    let text = messages(language)?;
    fill(CLOSED, |name| {
        Some(match name {
            "lang" => language.code().into(),
            "title" => escape(&text.closed_title),
            "text" => escape(&text.closed),
            _ => return None,
        })
    })
}

pub fn failed_page() -> Option<String> {
    notice(|text| &text.failed)
}

pub fn not_found_page() -> Option<String> {
    notice(|text| &text.not_found)
}

/// The language is unknown here, so it is Indonesian with an English line.
fn notice(words: fn(&Messages) -> &str) -> Option<String> {
    let id = words(messages(Language::Id)?);
    let en = words(messages(Language::En)?);
    fill(NOTICE, |name| {
        Some(match name {
            "text" => escape(id),
            "english" => escape(en),
            _ => return None,
        })
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_closed_page_follows_the_language() {
        let id = closed_page(Language::Id).unwrap();
        assert!(id.contains("<html lang=\"id\">"));
        assert!(id.contains("Halaman ini sudah ditutup."));
        let en = closed_page(Language::En).unwrap();
        assert!(en.contains("<html lang=\"en\">"));
        assert!(en.contains("This page is now closed."));
        let failed = failed_page().unwrap();
        assert!(failed.contains("Maaf") && failed.contains("<p lang=\"en\">Sorry"));
        let missing = not_found_page().unwrap();
        assert!(missing.contains("Halaman tidak ditemukan."));
        assert!(missing.contains("<p lang=\"en\">Page not found.</p>"));
    }
}
