//! What a confirmation answered.

use crate::bindings::string;
use chrono::NaiveDate;
use serde::Deserialize;
use worker::{D1Database, D1PreparedStatement, Result};

#[derive(Deserialize)]
pub struct Receipt {
    pub invitation_code: String,
    pub end_date: NaiveDate,
    /// None once the invitation is removed.
    pub address: Option<String>,
}

pub(super) fn query(db: &D1Database, transaction: &str) -> Result<D1PreparedStatement> {
    // The transaction_number column uses NOCASE for both lookups and uniqueness.
    db.prepare(
        "SELECT payments.invitation_code, payments.end_date, invitations.address
         FROM payments LEFT JOIN invitations ON invitations.code = payments.invitation_code
         WHERE payments.transaction_number = ?",
    )
    .bind(&[string(transaction)])
}

pub async fn receipt(db: &D1Database, transaction: &str) -> Result<Option<Receipt>> {
    query(db, transaction)?.first(None).await
}
