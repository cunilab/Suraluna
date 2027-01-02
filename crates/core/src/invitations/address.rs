//! Addresses of invitations. Each one is a DNS label, so it can become a
//! subdomain later.

use super::field_error::ErrorCode;

pub const MIN: usize = 3;
pub const MAX: usize = 50;

/// Locally, guests open an invitation at `<address>.<BASE_HOST>`. It is set only
/// here: the invitation app reads it here, the website and the scripts read it
/// from the contract. An online environment says its own in
/// `scripts/environments.mjs`.
pub const BASE_HOST: &str = "localhost:8788";

/// Every path of the site, every name that Suraluna needs as a subdomain of its
/// own, such as for mail, and names that must not look like a customer's
/// invitation.
pub const RESERVED: &[&str] = &[
    "404",
    "abuse",
    "account",
    "accounts",
    "admin",
    "administrator",
    "akun",
    "api",
    "app",
    "assets",
    "auth",
    "autoconfig",
    "autodiscover",
    "backup",
    "bantuan",
    "bayar",
    "beranda",
    "beta",
    "billing",
    "blog",
    "bounce",
    "brand",
    "buat",
    "cdn",
    "checkout",
    "contact",
    "create",
    "daftar",
    "dashboard",
    "demo",
    "dev",
    "docs",
    "download",
    "edit",
    "email",
    "en",
    "favicon",
    "files",
    "fonts",
    "ftp",
    "halaman",
    "harga",
    "health",
    "help",
    "hostmaster",
    "id",
    "images",
    "imap",
    "img",
    "index",
    "info",
    "internal",
    "kebijakan",
    "kontak",
    "localhost",
    "login",
    "logs",
    "mail",
    "mailer",
    "masuk",
    "media",
    "metrics",
    "monitor",
    "mta-sts",
    "mx1",
    "mx2",
    "news",
    "newsletter",
    "no-reply",
    "noreply",
    "not-found",
    "ns1",
    "ns2",
    "ns3",
    "ns4",
    "official",
    "openpgpkey",
    "owner",
    "pages",
    "pay",
    "payment",
    "pemilik",
    "pop",
    "portal",
    "postmaster",
    "preview",
    "privacy",
    "privasi",
    "promo",
    "proxy",
    "public",
    "register",
    "resmi",
    "robots",
    "root",
    "sandbox",
    "secure",
    "security",
    "send",
    "server",
    "shop",
    "signin",
    "signup",
    "sitemap",
    "smtp",
    "sso",
    "staging",
    "static",
    "status",
    "support",
    "suraluna",
    "syarat",
    "system",
    "taman",
    "tentang",
    "terms",
    "test",
    "themes",
    "ubah",
    "undangan",
    "upload",
    "uploads",
    "vpn",
    "web",
    "webmail",
    "webmaster",
    "wpad",
    "www",
];

/// a-z, 0-9 and single hyphens, starting and ending with a letter or number.
pub fn is_valid(address: &str) -> bool {
    (MIN..=MAX).contains(&address.len())
        && address.split('-').all(|part| {
            !part.is_empty()
                && part
                    .bytes()
                    .all(|byte| byte.is_ascii_lowercase() || byte.is_ascii_digit())
        })
}

pub fn is_reserved(address: &str) -> bool {
    RESERVED.contains(&address)
}

/// Why nobody may use an address, if that is so.
pub fn problem(address: &str) -> Option<ErrorCode> {
    if !is_valid(address) {
        Some(ErrorCode::AddressFormat)
    } else if is_reserved(address) {
        Some(ErrorCode::AddressReserved)
    } else {
        None
    }
}

/// Why an invitation may not have this address, if that is so. Reserved names
/// are refused when an address is chosen or changed: an invitation that already
/// has its address keeps it, also when the name was reserved later.
pub fn problem_for(address: &str, held: Option<&str>) -> Option<ErrorCode> {
    problem(address).filter(|code| *code != ErrorCode::AddressReserved || held != Some(address))
}

/// Addresses to offer when a valid one is taken, best first.
pub fn suggestions(taken: &str, year: i32) -> Vec<String> {
    std::iter::once(year.to_string())
        .chain((2..=20).map(|number| number.to_string()))
        .filter_map(|ending| {
            let room = MAX.checked_sub(ending.len() + 1)?;
            let start = taken.get(..room.min(taken.len()))?.trim_end_matches('-');
            let address = format!("{start}-{ending}");
            (problem(&address).is_none() && address != taken).then_some(address)
        })
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;

    /// The website tests the same list against its own copy of the shape.
    #[derive(serde::Deserialize)]
    struct Examples {
        valid: Vec<String>,
        invalid: Vec<String>,
    }

    #[test]
    fn an_address_is_a_dns_label() {
        let examples: Examples =
            serde_json::from_str(include_str!("address_examples.json")).unwrap();
        for address in &examples.valid {
            assert!(is_valid(address), "{address}");
        }
        for address in &examples.invalid {
            assert_eq!(
                problem(address),
                Some(ErrorCode::AddressFormat),
                "{address}"
            );
        }
    }

    #[test]
    fn a_reserved_name_is_refused_only_when_it_is_chosen() {
        let reserved = Some(ErrorCode::AddressReserved);
        assert_eq!(problem_for("docs", None), reserved);
        assert_eq!(problem_for("docs", Some("raka-nadia")), reserved);
        assert_eq!(problem_for("docs", Some("docs")), None);
        // Keeping a name never excuses its shape.
        assert_eq!(
            problem_for("a--b", Some("a--b")),
            Some(ErrorCode::AddressFormat)
        );
    }

    #[test]
    fn site_paths_and_system_names_are_reserved() {
        for address in [
            "www", "api", "admin", "buat", "ubah", "brand", "mail", "app", "help", "status",
            "suraluna", "taman", "404", "index", "create", "edit", "themes",
        ] {
            assert_eq!(
                problem(address),
                Some(ErrorCode::AddressReserved),
                "{address}"
            );
        }
        // The language paths are too short to be addresses today. They are
        // listed so that they stay taken if the shortest length changes.
        assert!(is_reserved("en") && is_reserved("id"));
        assert!(
            RESERVED
                .iter()
                .all(|word| is_valid(word) || ["en", "id"].contains(word)),
            "a word that is never a valid address does not belong in the list"
        );
    }

    #[test]
    fn suggestions_are_valid_addresses_even_when_the_taken_one_is_long() {
        assert_eq!(
            suggestions("raka-nadia", 2027)[..3],
            ["raka-nadia-2027", "raka-nadia-2", "raka-nadia-3"]
        );
        for taken in [
            "a".repeat(MAX),
            format!("{}-{}", "a".repeat(44), "b".repeat(5)),
        ] {
            for address in suggestions(&taken, 2027) {
                assert_eq!(problem(&address), None, "{address}");
            }
        }
    }
}
