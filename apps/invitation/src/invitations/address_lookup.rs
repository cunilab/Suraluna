//! The one place that finds an invitation by its address: the label before the
//! base host, as in `raka-nadia.suraluna.com`.

use chrono::NaiveDate;
use suraluna_core::invitations::address::{self, BASE_HOST};
use suraluna_store::invitations::guest::{Guests, Published};
use worker::{Request, Result};

/// None for a host name that shows nobody's invitation, whatever the reason.
pub async fn find(
    request: &Request,
    guests: &Guests,
    today: NaiveDate,
) -> Result<Option<Published>> {
    let url = request.url()?;
    let Some(name) = url.host_str().and_then(|host| label(host, BASE_HOST)) else {
        return Ok(None);
    };
    guests.published(&name, today).await
}

/// Exactly one label before the base host, in any letter case. Neither port
/// counts, and a badly formed name is nobody's. Reserved names are not looked
/// at here: an invitation that has one keeps it.
fn label(host: &str, base_host: &str) -> Option<String> {
    let base = base_host.split(':').next()?;
    let host = host.split(':').next()?.to_ascii_lowercase();
    let name = host.strip_suffix(base)?.strip_suffix('.')?;
    // A valid address holds no dot, so deeper names stop here too.
    address::is_valid(name).then(|| name.to_owned())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn one_label_before_the_base_host_names_an_invitation() {
        for host in [
            "raka-nadia.localhost",
            "raka-nadia.localhost:8788",
            "raka-nadia.localhost:1",
            "Raka-Nadia.LocalHost:8788",
        ] {
            assert_eq!(label(host, "localhost:8788").unwrap(), "raka-nadia");
        }
        assert_eq!(
            label("raka-nadia.suraluna.com", "suraluna.com").unwrap(),
            "raka-nadia"
        );
    }

    #[test]
    fn a_name_reserved_later_is_still_looked_up() {
        assert_eq!(label("docs.localhost", "localhost:8788").unwrap(), "docs");
    }

    #[test]
    fn every_other_host_is_nobodys() {
        for host in [
            "localhost",
            "localhost:8788",
            ".localhost",
            "a.raka-nadia.localhost",
            "raka-nadia.a.localhost",
            "raka-nadialocalhost",
            "raka-nadia.localhost.",
            "raka-nadia.localhost.example.com",
            "raka-nadia.example.com",
            "raka-nadia.otherlocalhost",
            "127.0.0.1:8788",
            "[::1]:8788",
            "ab.localhost",
            "-raka.localhost",
            "raka--nadia.localhost",
            "raka_nadia.localhost",
            "xn--andr-epa.localhost",
        ] {
            assert_eq!(label(host, "localhost:8788"), None, "{host}");
        }
    }
}
