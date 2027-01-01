//! The first save of an invitation, also when it has to be repeated.

use super::addresses::free_address;
use super::record::{Days, Saved};
use crate::batch::{changes, second};
use crate::bindings::{date, string};
use serde::Deserialize;
use worker::{D1Database, Result};

/// False when the code, the address or the attempt is already in use.
pub async fn create(
    db: &D1Database,
    code: &str,
    attempt_hash: &str,
    saved: &Saved<'_>,
    days: Days,
) -> Result<bool> {
    let insert = db
        .prepare(
            "INSERT INTO invitations (code, last_changed_on, address, content, key_hash, attempt_hash)
             SELECT ?1, ?2, ?3, ?4, ?5, ?6
             WHERE NOT EXISTS (SELECT 1 FROM payments WHERE invitation_code = ?1)
             ON CONFLICT DO NOTHING",
        )
        .bind(&[
            string(code),
            date(days.today),
            string(saved.address),
            string(saved.content),
            string(saved.key_hash),
            string(attempt_hash),
        ])?;
    let results = db
        .batch(vec![free_address(db, saved.address, days)?, insert])
        .await?;
    Ok(changes(second(&results)?)? == 1)
}

#[derive(Deserialize)]
pub struct Retried {
    pub code: String,
    pub revision: u32,
}

/// The same first save again, because the browser never got the answer. The
/// draft gets a new key. None when there is no such draft.
pub async fn retry(
    db: &D1Database,
    attempt_hash: &str,
    saved: &Saved<'_>,
    days: Days,
) -> Result<Option<Retried>> {
    let exists = db
        .prepare(
            "SELECT 1 AS found FROM invitations
             WHERE attempt_hash = ?1 AND end_date IS NULL AND last_changed_on > ?2",
        )
        .bind(&[string(attempt_hash), date(days.cutoff)])?
        .first::<u32>(Some("found"))
        .await?;
    if exists.is_none() {
        return Ok(None);
    }
    let update = db
        .prepare(
            "UPDATE OR IGNORE invitations
             SET address = ?1, content = ?2, key_hash = ?3, last_changed_on = ?4,
                 revision = revision + 1
             WHERE attempt_hash = ?5 AND end_date IS NULL AND last_changed_on > ?6
             RETURNING code, revision",
        )
        .bind(&[
            string(saved.address),
            string(saved.content),
            string(saved.key_hash),
            date(days.today),
            string(attempt_hash),
            date(days.cutoff),
        ])?;
    let results = db
        .batch(vec![free_address(db, saved.address, days)?, update])
        .await?;
    Ok(second(&results)?.results::<Retried>()?.pop())
}
