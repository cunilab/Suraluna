//! A later save.

use super::addresses::free_address;
use super::record::{Days, Saved};
use crate::batch::{changes, second};
use crate::bindings::{date, string};
use worker::wasm_bindgen::JsValue;
use worker::{D1Database, Result};

/// Saves only over the revision the customer started from. A published
/// invitation keeps its address. False means nothing was written.
pub async fn update(
    db: &D1Database,
    code: &str,
    revision: u32,
    saved: &Saved<'_>,
    days: Days,
) -> Result<bool> {
    let update = db
        .prepare(
            "UPDATE OR IGNORE invitations
             SET address = ?1, content = ?2, last_changed_on = ?3, revision = revision + 1
             WHERE code = ?4 AND key_hash = ?5 AND revision = ?6
               AND ((end_date IS NULL AND last_changed_on > ?7)
                    OR (end_date >= ?3 AND address = ?1))",
        )
        .bind(&[
            string(saved.address),
            string(saved.content),
            date(days.today),
            string(code),
            string(saved.key_hash),
            JsValue::from(revision),
            date(days.cutoff),
        ])?;
    let results = db
        .batch(vec![free_address(db, saved.address, days, None)?, update])
        .await?;
    Ok(changes(second(&results)?)? == 1)
}
