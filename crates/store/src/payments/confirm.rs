//! Writing a confirmed payment.

use super::receipt::{Receipt, query};
use crate::batch::second;
use crate::bindings::{date, string};
use chrono::NaiveDate;
use suraluna_core::invitations::lifecycle::InvitationDates;
use suraluna_core::payments::offer::PRICE_IDR;
use worker::wasm_bindgen::JsValue;
use worker::{D1Database, Result};

/// Insert only if the dates used to calculate the renewal are still current.
/// The trigger updates the invitation. None means the caller must read its
/// dates again.
pub async fn confirm(
    db: &D1Database,
    code: &str,
    transaction: &str,
    confirmed_at_ms: i64,
    previous: &InvitationDates,
    end_date: NaiveDate,
) -> Result<Option<Receipt>> {
    let insert = db
        .prepare(
            "INSERT INTO payments
                (transaction_number, invitation_code, amount_idr, method, confirmed_at_ms, end_date)
             SELECT ?1, code, ?2, 'gopay_manual', ?3, ?4 FROM invitations
             WHERE code = ?5 AND last_changed_on = ?6 AND end_date IS ?7
               AND content IS NOT NULL AND address IS NOT NULL AND key_hash IS NOT NULL
             ON CONFLICT(transaction_number) DO NOTHING",
        )
        .bind(&[
            string(transaction),
            JsValue::from(PRICE_IDR),
            JsValue::from_f64(confirmed_at_ms as f64),
            date(end_date),
            string(code),
            date(previous.last_changed_on),
            previous.end_date.map_or(JsValue::NULL, date),
        ])?;
    let results = db.batch(vec![insert, query(db, transaction)?]).await?;
    Ok(second(&results)?.results::<Receipt>()?.pop())
}
