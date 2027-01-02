//! The one door for guests. It takes the database for itself and reads only
//! what guests may see, so `apps/invitation` holds no database handle.
//! `scripts/checks/structure.test.mjs` lists what this file may have.

use crate::bindings::{date, string};
use chrono::NaiveDate;
use serde::Deserialize;
use suraluna_core::invitations::lifecycle::deletion_cutoff;
use worker::{Env, Error, Result};

// `end_date > cutoff` is "published and not deleted" of `core`'s lifecycle; a
// draft has no end date, so it gives no row.
const PUBLISHED: &str = "
    SELECT content, end_date FROM invitations
    WHERE address = ?1 AND end_date > ?2";

/// A published invitation, online or closed.
#[derive(Deserialize)]
pub struct Published {
    pub content: Option<String>,
    pub end_date: NaiveDate,
}

pub struct Guests(Env);

impl Guests {
    pub fn new(env: Env) -> Self {
        Self(env)
    }

    pub async fn published(&self, address: &str, today: NaiveDate) -> Result<Option<Published>> {
        let cutoff = deletion_cutoff(today)
            .ok_or_else(|| Error::RustError("Invalid calendar date".into()))?;
        self.0
            .d1("DB")?
            .prepare(PUBLISHED)
            .bind(&[string(address), date(cutoff)])?
            .first(None)
            .await
    }
}
