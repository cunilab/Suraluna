//! Removing invitations whose time is over. Their receipts stay.

use crate::batch::changes;
use crate::bindings::date;
use chrono::NaiveDate;
use worker::{D1Database, Result};

pub async fn delete_due(db: &D1Database, cutoff: NaiveDate) -> Result<usize> {
    let result = db
        .prepare(
            "DELETE FROM invitations
             WHERE end_date <= ?1 OR (end_date IS NULL AND last_changed_on <= ?1)",
        )
        .bind(&[date(cutoff)])?
        .run()
        .await?;
    changes(&result)
}
