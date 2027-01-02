//! Addresses of invitations. Each one is a DNS label, so it can become a
//! subdomain later.

use super::field_error::ErrorCode;

pub const MIN: usize = 3;
pub const MAX: usize = 50;

/// Guests open an invitation at `<address>.<BASE_HOST>`. It is set only here:
/// the invitation app reads it here, the website and the scripts read it from
/// the contract.
pub const BASE_HOST: &str = "localhost:8788";

/// Every path of the site, and names that must not look like a customer's
/// invitation.
pub const RESERVED: &[&str] = &[
    "404",
    "account",
    "admin",
    "administrator",
    "akun",
    "api",
    "app",
    "assets",
    "autodiscover",
    "bantuan",
    "bayar",
    "beranda",
    "billing",
    "blog",
    "brand",
    "buat",
    "create",
    "cdn",
    "daftar",
    "dashboard",
    "demo",
    "dev",
    "edit",
    "en",
    "favicon",
    "fonts",
    "ftp",
    "halaman",
    "harga",
    "health",
    "help",
    "id",
    "imap",
    "index",
    "info",
    "kebijakan",
    "kontak",
    "localhost",
    "login",
    "mail",
    "masuk",
    "not-found",
    "ns1",
    "ns2",
    "official",
    "owner",
    "pages",
    "pay",
    "payment",
    "pemilik",
    "pop",
    "privasi",
    "promo",
    "public",
    "register",
    "resmi",
    "robots",
    "root",
    "secure",
    "shop",
    "signup",
    "sitemap",
    "smtp",
    "staging",
    "static",
    "status",
    "support",
    "suraluna",
    "syarat",
    "system",
    "taman",
    "tentang",
    "test",
    "themes",
    "ubah",
    "undangan",
    "webmail",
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

    #[test]
    fn an_address_is_a_dns_label() {
        for address in ["abc", "raka-nadia", "a1-2b-3c", &"a".repeat(MAX)] {
            assert_eq!(problem(address), None, "{address}");
        }
        for address in [
            "",
            "ab",
            &"a".repeat(MAX + 1),
            "-abc",
            "abc-",
            "a--bc",
            "Raka",
            "raka_nadia",
            "raka nadia",
            "raka.nadia",
            "raka/nadia",
            "andré",
            "<script>",
        ] {
            assert_eq!(
                problem(address),
                Some(ErrorCode::AddressFormat),
                "{address}"
            );
        }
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
