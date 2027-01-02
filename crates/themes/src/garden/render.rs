//! The guest page of a wedding invitation.

use super::countdown::countdown;
use super::events::events;
use super::names::{name_block, width_class};
use super::people::person;
use crate::dates::{day_name, long_date, month_name};
use crate::html::{escape, fill, format};
use crate::messages::messages;
use chrono::Datelike;
use suraluna_core::invitations::calendar::parse_date;
use suraluna_core::invitations::wedding::content::WeddingContent;

const PAGE: &str = include_str!("page.html");
const COUNTDOWN_SCRIPT: &str = "\n<script src=\"/themes/garden/countdown.js\" defer></script>";

/// Returns None only for content that did not pass [`WeddingContent::check`].
///
/// A preview runs no script, so its countdown is filled in here and its "open"
/// link stays inside the frame that shows it.
pub fn render(content: &WeddingContent, now_ms: i64, preview: bool) -> Option<String> {
    let WeddingContent {
        language,
        groom,
        bride,
        zone,
        first,
        second,
    } = content;
    let text = messages(*language)?;
    let date = parse_date(&first.date)?;
    let day = long_date(text, date)?;
    // Both names get the same size, the one the longest word of either allows.
    let width = width_class(&groom.call).max(width_class(&bride.call));
    let couple = format!("{} & {}", groom.call, bride.call);
    let title = format(&text.title, &[("names", &couple)])?;
    let description = format(&text.description, &[("names", &couple), ("date", &day)])?;
    let long = groom.call.chars().count().max(bride.call.chars().count()) > 12;
    let size = if long { " long" } else { "" };
    let countdown = countdown(text, date, &first.start, *zone, now_ms, preview)?;
    let script = if preview || countdown.is_empty() {
        ""
    } else {
        COUNTDOWN_SCRIPT
    };
    let events = events(text, first, second.as_ref(), *zone)?;

    fill(PAGE, |name| {
        Some(match name {
            "lang" => language.code().into(),
            "locale" => escape(&text.locale),
            "title" => escape(&title),
            "description" => escape(&description),
            "script" => script.into(),
            "hero_size" | "end_size" => size.into(),
            "groom_call" => name_block(&groom.call, width),
            "bride_call" => name_block(&bride.call, width),
            "date" => escape(&day),
            "open_href" => if preview { "about:srcdoc#day" } else { "#day" }.into(),
            "weekday" => escape(day_name(text, date)),
            "day" => date.day().to_string(),
            "month" => escape(&format!("{} {}", month_name(text, date), date.year())),
            "countdown" => countdown.clone(),
            "groom" => person(groom, &text.groom_role),
            "bride" => person(bride, &text.bride_role),
            "events" => events.clone(),
            "kicker" => escape(&text.kicker),
            "open" => escape(&text.open),
            "day_heading" => escape(&text.day_heading),
            "greeting_heading" => escape(&text.greeting_heading),
            "greeting" => escape(&text.greeting),
            "couple_heading" => escape(&text.couple_heading),
            "events_heading" => escape(&text.events_heading),
            "thanks_heading" => escape(&text.thanks_heading),
            "thanks" => escape(&text.thanks),
            "made_with" => escape(&text.made_with),
            _ => return None,
        })
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use suraluna_core::invitations::language::Language;
    use suraluna_core::invitations::wedding::sample::content;
    use suraluna_core::invitations::wedding::zone::Zone;

    /// 2027-01-01T00:00:00Z
    const NOW: i64 = 1_798_761_600_000;
    const ATTACK: &str = "\"'><script>alert(1)</script><img src=x onerror=a>{{title}}";

    fn page(content: &WeddingContent) -> String {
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
        assert!(html.contains("<html lang=\"id\">"));
    }

    #[test]
    fn the_fixed_texts_follow_the_language_and_typed_text_does_not() {
        let mut content = content();
        content.language = Language::En;
        let html = page(&content);
        for text in [
            "<html lang=\"en\">",
            "<meta property=\"og:locale\" content=\"en_US\">",
            "<title>The Wedding of Raka &amp; Nadia</title>",
            "on Saturday, 12 June 2027.",
            "<span>Saturday</span> <b>12</b> <span>June 2027</span>",
            "09:00 – 10:00 WIB",
            "<small>days</small>",
            "Open invitation",
            "Open map",
            "The groom",
            "Made with Suraluna",
            "Akad Nikah",
            "Putra pertama dari Bapak Hendra &amp; Ibu Maya",
        ] {
            assert!(html.contains(text), "{text}");
        }
        for text in ["Buka", "Mempelai", "Sabtu", "Dibuat"] {
            assert!(!html.contains(text), "{text}");
        }
        content.first.end = String::new();
        assert!(page(&content).contains("From 09:00 WIB"));
    }

    #[test]
    fn an_event_may_end_after_midnight() {
        let mut content = content();
        content.first.start = "19:00".into();
        content.first.end = "00:30".into();
        assert!(page(&content).contains("19.00 – 00.30 WIB"));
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
                html.matches("<script src=\"/themes/garden/").count()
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
        assert_eq!(html.matches("<span class=\"nm n7\">").count(), 4);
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
        assert!(before.contains("about:srcdoc#day"));
        let earlier = render(&content, start - 93_784_000, true).unwrap();
        for cell in [
            "<b>01</b><small>hari</small>",
            "<b>02</b><small>jam</small>",
            "<b>03</b><small>menit</small>",
            "<b>04</b><small>detik</small>",
        ] {
            assert!(earlier.contains(cell), "{cell}");
        }
        let after = render(&content, start, false).unwrap();
        assert!(!after.contains("class=\"count\""));
        assert!(!after.contains("<script"));
    }
}
