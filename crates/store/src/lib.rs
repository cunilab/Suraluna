use chrono::NaiveDate;
use serde::Deserialize;
use suraluna_core::{PRICE_IDR, PageDates};
use worker::{D1Database, D1PreparedStatement, D1Result, Error, Result, wasm_bindgen::JsValue};

#[derive(Deserialize)]
struct PageRow {
    last_changed_on: NaiveDate,
    end_date: Option<NaiveDate>,
}

#[derive(Deserialize)]
pub struct Receipt {
    pub page_code: String,
    pub end_date: NaiveDate,
}

pub async fn is_ready(db: &D1Database) -> Result<()> {
    db.prepare("SELECT EXISTS(SELECT 1 FROM pages), EXISTS(SELECT 1 FROM payments)")
        .run()
        .await?;
    Ok(())
}

pub async fn create_draft(db: &D1Database, code: &str, today: NaiveDate) -> Result<bool> {
    let result = db
        .prepare(
            "INSERT INTO pages (code, last_changed_on)
             SELECT ?1, ?2 WHERE NOT EXISTS (SELECT 1 FROM payments WHERE page_code = ?1)
             ON CONFLICT(code) DO NOTHING",
        )
        .bind(&[string(code), date(today)])?
        .run()
        .await?;
    Ok(changes(&result)? == 1)
}

pub async fn page_dates(db: &D1Database, code: &str) -> Result<Option<PageDates>> {
    let page = db
        .prepare("SELECT last_changed_on, end_date FROM pages WHERE code = ?")
        .bind(&[string(code)])?
        .first::<PageRow>(None)
        .await?;
    Ok(page.map(|page| PageDates {
        last_changed_on: page.last_changed_on,
        end_date: page.end_date,
    }))
}

fn receipt_query(db: &D1Database, transaction: &str) -> Result<D1PreparedStatement> {
    db.prepare("SELECT page_code, end_date FROM payments WHERE transaction_number = ?")
        .bind(&[string(transaction)])
}

pub async fn receipt(db: &D1Database, transaction: &str) -> Result<Option<Receipt>> {
    receipt_query(db, transaction)?.first(None).await
}

/// Insert only if the dates used to calculate the renewal are still current.
/// The trigger updates the page. None means the caller must read its dates again.
pub async fn confirm_payment(
    db: &D1Database,
    code: &str,
    transaction: &str,
    confirmed_at_ms: i64,
    previous: &PageDates,
    end_date: NaiveDate,
) -> Result<Option<Receipt>> {
    let insert = db
        .prepare(
            "INSERT INTO payments
                (transaction_number, page_code, amount_idr, method, confirmed_at_ms, end_date)
             SELECT ?1, code, ?2, 'gopay_manual', ?3, ?4 FROM pages
             WHERE code = ?5 AND last_changed_on = ?6 AND end_date IS ?7
             ON CONFLICT(transaction_number) DO NOTHING
             RETURNING transaction_number",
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
    let results = db
        .batch(vec![insert, receipt_query(db, transaction)?])
        .await?;
    let [insert, receipt] = results.as_slice() else {
        return Err(Error::RustError("Unexpected payment batch result".into()));
    };
    // RETURNING counts the inserted payment without including the trigger's update.
    let inserted = insert.results::<serde::de::IgnoredAny>()?.len();
    let receipt = receipt.results::<Receipt>()?.pop();
    if inserted == 1 && receipt.is_none() {
        return Err(Error::RustError("Missing payment receipt".into()));
    }
    Ok(receipt)
}

pub async fn delete_due(db: &D1Database, cutoff: NaiveDate) -> Result<usize> {
    let result = db
        .prepare(
            "DELETE FROM pages
             WHERE end_date <= ?1 OR (end_date IS NULL AND last_changed_on <= ?1)",
        )
        .bind(&[date(cutoff)])?
        .run()
        .await?;
    changes(&result)
}

fn changes(result: &D1Result) -> Result<usize> {
    result
        .meta()?
        .and_then(|meta| meta.changes)
        .ok_or_else(|| Error::RustError("Missing D1 changes count".into()))
}

fn date(value: NaiveDate) -> JsValue {
    string(&value.to_string())
}

fn string(value: &str) -> JsValue {
    JsValue::from_str(value)
}
