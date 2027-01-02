//! The link behind the map button.

use url::Url;

pub const MAP_MAX: usize = 500;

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

/// The link used when none is given: a search for the place.
pub fn map_search_link(place: &str, address: &str) -> String {
    let mut url = String::from("https://www.google.com/maps/search/?api=1&query=");
    let query = format!("{place}, {}", address.replace('\n', " "));
    url.extend(url::form_urlencoded::byte_serialize(query.as_bytes()));
    url
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::invitations::wedding::content::tests::fields;
    use crate::invitations::wedding::sample::content;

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
            let mut content = content();
            content.first.map = link.into();
            assert_eq!(fields(&mut content), ["first.map"], "{link}");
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
