//! The one place that finds an invitation by its address. Today the address is
//! the path; a subdomain would be read here instead.

use suraluna_core::invitations::address;
use suraluna_store::invitations::{Invitation, by_address};
use worker::{Env, Request, Result};

pub enum Lookup {
    Found(Invitation),
    /// The same address without a `/` at the end, and its query.
    Moved(String),
    Nothing,
}

pub async fn find(request: &Request, env: &Env) -> Result<Lookup> {
    let path = request.path();
    let Some(rest) = path.strip_prefix('/') else {
        return Ok(Lookup::Nothing);
    };
    let name = rest.strip_suffix('/').unwrap_or(rest);
    if address::problem(name).is_some() {
        return Ok(Lookup::Nothing);
    }
    // Moved whether or not anybody has the address, so it tells nothing.
    if name != rest {
        let query = match request.url()?.query() {
            Some(query) => format!("?{query}"),
            None => String::new(),
        };
        return Ok(Lookup::Moved(format!("/{name}{query}")));
    }
    Ok(match by_address(&env.d1("DB")?, name).await? {
        Some(invitation) => Lookup::Found(invitation),
        None => Lookup::Nothing,
    })
}
