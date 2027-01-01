//! Reading one invitation.

use super::record::Invitation;
use crate::bindings::string;
use chrono::NaiveDate;
use serde::Deserialize;
use suraluna_core::invitations::lifecycle::InvitationDates;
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

#[derive(Deserialize)]
struct DatesRow {
    last_changed_on: NaiveDate,
    end_date: Option<NaiveDate>,
}

pub async fn dates(db: &D1Database, code: &str) -> Result<Option<InvitationDates>> {
    let row = db
        .prepare("SELECT last_changed_on, end_date FROM invitations WHERE code = ?")
        .bind(&[string(code)])?
        .first::<DatesRow>(None)
        .await?;
    Ok(row.map(|row| InvitationDates {
        last_changed_on: row.last_changed_on,
        end_date: row.end_date,
    }))
}
