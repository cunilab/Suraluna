//! The first save of an invitation, also when it has to be repeated.

use super::addresses::free_address;
use super::record::{Days, Saved};
use crate::batch::{changes, second};
use crate::bindings::{date, string};
use worker::{D1Database, Result};

/// False when the code, the address or the key is already in use.
pub async fn create(db: &D1Database, code: &str, saved: &Saved<'_>, days: Days) -> Result<bool> {
    let insert = db
        .prepare(
            "INSERT INTO invitations (code, last_changed_on, address, content, key_hash)
             SELECT ?1, ?2, ?3, ?4, ?5
             WHERE NOT EXISTS (SELECT 1 FROM payments WHERE invitation_code = ?1)
             ON CONFLICT DO NOTHING",
        )
        .bind(&[
            string(code),
            date(days.today),
            string(saved.address),
            string(saved.content),
            string(saved.key_hash),
        ])?;
    let results = db
        .batch(vec![
            free_address(db, saved.address, days, Some(saved.key_hash))?,
            insert,
        ])
        .await?;
    Ok(changes(second(&results)?)? == 1)
}
