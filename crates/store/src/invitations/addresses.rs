//! Which addresses are taken.

use super::record::Days;
use crate::bindings::{date, string};
use serde::Deserialize;
use worker::{D1Database, D1PreparedStatement, Result};

/// An invitation that is due for removal no longer holds its address, even
/// before the daily cleanup has run. Run this in the batch that takes the
/// address.
pub(super) fn free_address(
    db: &D1Database,
    address: &str,
    days: Days,
    new_key_hash: Option<&str>,
) -> Result<D1PreparedStatement> {
    db.prepare(
        "DELETE FROM invitations
         WHERE address = ?1 AND (end_date <= ?2 OR (end_date IS NULL AND last_changed_on <= ?2))
           AND NOT EXISTS (SELECT 1 FROM invitations WHERE key_hash = ?3)",
    )
    .bind(&[
        string(address),
        date(days.cutoff),
        new_key_hash.map_or(worker::wasm_bindgen::JsValue::NULL, string),
    ])
}

#[derive(Deserialize)]
struct AddressRow {
    address: String,
}

/// Which of these addresses belong to an invitation that is still kept.
pub async fn held_addresses(
    db: &D1Database,
    addresses: &[String],
    days: Days,
) -> Result<Vec<String>> {
    // D1 allows 100 bound values; the callers ask about at most a few dozen.
    let places = vec!["?"; addresses.len()].join(", ");
    let mut values = vec![date(days.cutoff)];
    values.extend(addresses.iter().map(|address| string(address)));
    let rows = db
        .prepare(format!(
            "SELECT address FROM invitations
             WHERE NOT coalesce(end_date <= ?1, last_changed_on <= ?1)
               AND address IN ({places})"
        ))
        .bind(&values)?
        .all()
        .await?
        .results::<AddressRow>()?;
    Ok(rows.into_iter().map(|row| row.address).collect())
}
