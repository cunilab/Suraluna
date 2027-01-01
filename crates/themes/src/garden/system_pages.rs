//! The pages without an invitation on them: closed, and something went wrong.

use crate::invitations::language::Language;
use crate::themes::html::{escape, fill};
use crate::themes::messages::messages;

const CLOSED: &str = include_str!("closed.html");
const FAILED: &str = include_str!("failed.html");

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

/// The language is unknown here, so it is Indonesian with an English line.
pub fn failed_page() -> Option<String> {
    let id = messages(Language::Id)?;
    let en = messages(Language::En)?;
    fill(FAILED, |name| {
        Some(match name {
            "text" => escape(&id.failed),
            "english" => escape(&en.failed),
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
    }
}
