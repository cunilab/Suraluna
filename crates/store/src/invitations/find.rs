//! Reading one invitation.

use super::record::Invitation;
use crate::bindings::string;
use worker::{D1Database, Result};

const COLUMNS: &str =
    "SELECT code, address, content, key_hash, revision, last_changed_on, end_date FROM invitations";

pub async fn by_code(db: &D1Database, code: &str) -> Result<Option<Invitation>> {
    db.prepare(format!("{COLUMNS} WHERE code = ?"))
        .bind(&[string(code)])?
        .first(None)
        .await
}

pub async fn by_address(db: &D1Database, address: &str) -> Result<Option<Invitation>> {
    db.prepare(format!("{COLUMNS} WHERE address = ?"))
        .bind(&[string(address)])?
        .first(None)
        .await
}

pub async fn by_key_hash(db: &D1Database, key_hash: &str) -> Result<Option<Invitation>> {
    db.prepare(format!("{COLUMNS} WHERE key_hash = ?"))
        .bind(&[string(key_hash)])?
        .first(None)
        .await
}
