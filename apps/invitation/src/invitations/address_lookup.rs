//! The one place that finds an invitation by its address: the label before the
//! base host, as in `raka-nadia.suraluna.com`.

use suraluna_core::invitations::address::{self, BASE_HOST};
use suraluna_store::invitations::{Invitation, by_address};
use worker::{Env, Request, Result};

/// None for a host name that is nobody's invitation, whatever the reason.
pub async fn find(request: &Request, env: &Env) -> Result<Option<Invitation>> {
    let url = request.url()?;
    let Some(name) = url.host_str().and_then(|host| label(host, BASE_HOST)) else {
        return Ok(None);
    };
    by_address(&env.d1("DB")?, &name).await
}

/// Exactly one label before the base host, in any letter case. Neither port
/// counts, and reserved or badly formed names are nobody's.
fn label(host: &str, base_host: &str) -> Option<String> {
    let base = base_host.split(':').next()?;
    let host = host.split(':').next()?.to_ascii_lowercase();
    let name = host.strip_suffix(base)?.strip_suffix('.')?;
    // A valid address holds no dot, so deeper names stop here too.
    address::problem(name).is_none().then(|| name.to_owned())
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
            "www.localhost",
            "api.localhost",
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
