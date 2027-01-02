//! The one place that finds an invitation by its address. Where the address
//! stands is a setting of the environment: the label before the base host, as
//! in `raka-nadia.suraluna.com`, or, while there is no domain, the only segment
//! of the path, as in `<host>/raka-nadia`.

use chrono::NaiveDate;
use suraluna_core::invitations::address::{self, BASE_HOST};
use suraluna_store::invitations::guest::{Guests, Published};
use worker::{Env, Request, Result};

/// How this environment writes guest addresses.
pub struct Setting {
    /// `GUEST_FORM` is `path`. Anything else is the host name form.
    by_path: bool,
    /// `GUEST_HOST`, or the local base host without it.
    base_host: String,
}

impl Setting {
    pub fn of(env: &Env) -> Self {
        let text = |name| env.var(name).ok().map(|value| value.to_string());
        Self {
            by_path: text("GUEST_FORM").as_deref() == Some("path"),
            base_host: text("GUEST_HOST").unwrap_or_else(|| BASE_HOST.to_owned()),
        }
    }

    /// The address a request names, if it names one.
    fn address(&self, host: Option<&str>, path: &str) -> Option<String> {
        if self.by_path {
            segment(path)
        } else if path == "/" {
            label(host?, &self.base_host)
        } else {
            None
        }
    }
}

/// None for a request that shows nobody's invitation, whatever the reason.
pub async fn find(
    request: &Request,
    guests: &Guests,
    setting: &Setting,
    today: NaiveDate,
) -> Result<Option<Published>> {
    let url = request.url()?;
    let Some(name) = setting.address(url.host_str(), url.path()) else {
        return Ok(None);
    };
    guests.published(&name, today).await
}

/// Exactly one label before the base host, in any letter case. Neither port
/// counts.
fn label(host: &str, base_host: &str) -> Option<String> {
    let base = base_host.split(':').next()?;
    let host = host.split(':').next()?.to_ascii_lowercase();
    let name = host.strip_suffix(base)?.strip_suffix('.')?;
    well_formed(name)
}

/// Exactly one segment, in any letter case, and no slash after it.
fn segment(path: &str) -> Option<String> {
    well_formed(&path.strip_prefix('/')?.to_ascii_lowercase())
}

/// A badly formed name is nobody's. A valid address holds no dot and no slash,
/// so deeper names stop here too. Reserved names are not looked at: an
/// invitation that has one keeps it.
fn well_formed(name: &str) -> Option<String> {
    address::is_valid(name).then(|| name.to_owned())
}

#[cfg(test)]
mod tests {
    use super::*;

    fn by_host(base_host: &str) -> Setting {
        Setting {
            by_path: false,
            base_host: base_host.to_owned(),
        }
    }

    fn by_path() -> Setting {
        Setting {
            by_path: true,
            ..by_host("guests.example.workers.dev")
        }
    }

    #[test]
    fn one_label_before_the_base_host_names_an_invitation() {
        let local = by_host("localhost:8788");
        for host in [
            "raka-nadia.localhost",
            "raka-nadia.localhost:8788",
            "raka-nadia.localhost:1",
            "Raka-Nadia.LocalHost:8788",
        ] {
            assert_eq!(local.address(Some(host), "/").unwrap(), "raka-nadia");
        }
        assert_eq!(
            by_host("suraluna.com")
                .address(Some("raka-nadia.suraluna.com"), "/")
                .unwrap(),
            "raka-nadia"
        );
    }

    #[test]
    fn a_name_reserved_later_is_still_looked_up() {
        let local = by_host("localhost:8788");
        assert_eq!(local.address(Some("docs.localhost"), "/").unwrap(), "docs");
        assert_eq!(by_path().address(None, "/docs").unwrap(), "docs");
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
            let local = by_host("localhost:8788");
            assert_eq!(local.address(Some(host), "/"), None, "{host}");
        }
    }

    #[test]
    fn the_host_name_form_has_no_path() {
        let local = by_host("localhost:8788");
        for path in ["/raka-nadia", "//", "/index.html"] {
            assert_eq!(
                local.address(Some("raka-nadia.localhost"), path),
                None,
                "{path}"
            );
        }
    }

    #[test]
    fn one_segment_names_an_invitation_on_any_host() {
        for (host, path) in [
            (Some("guests.example.workers.dev"), "/raka-nadia"),
            (Some("other.example"), "/Raka-Nadia"),
            (None, "/raka-nadia"),
        ] {
            assert_eq!(by_path().address(host, path).unwrap(), "raka-nadia");
        }
    }

    #[test]
    fn every_other_path_is_nobodys() {
        for path in [
            "",
            "/",
            "//",
            "//raka-nadia",
            "/raka-nadia/",
            "/raka-nadia/x",
            "/a/raka-nadia",
            "/ab",
            "/-raka",
            "/raka--nadia",
            "/raka_nadia",
            "/raka%2Dnadia",
            "/index.html",
        ] {
            assert_eq!(by_path().address(None, path), None, "{path}");
        }
        // The host name names nobody in this form.
        assert_eq!(
            by_path().address(Some("raka-nadia.guests.example.workers.dev"), "/"),
            None
        );
    }
}
