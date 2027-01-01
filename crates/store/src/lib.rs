use chrono::NaiveDate;
use serde::Deserialize;
use suraluna_core::{PRICE_IDR, PageDates};
use worker::{D1Database, D1PreparedStatement, D1Result, Error, Result, wasm_bindgen::JsValue};

#[derive(Deserialize)]
struct DatesRow {
    last_changed_on: NaiveDate,
    end_date: Option<NaiveDate>,
}

#[derive(Deserialize)]
pub struct Page {
    pub code: String,
    pub address: Option<String>,
    pub content: Option<String>,
    pub key_hash: Option<String>,
    pub revision: u32,
    last_changed_on: NaiveDate,
    end_date: Option<NaiveDate>,
}

impl Page {
    pub fn dates(&self) -> PageDates {
        PageDates {
            last_changed_on: self.last_changed_on,
            end_date: self.end_date,
        }
    }
}

/// What the couple saves.
pub struct Saved<'a> {
    pub address: &'a str,
    pub content: &'a str,
    pub key_hash: &'a str,
}

/// The day of a save, and the last day from which pages are already due for
/// removal.
#[derive(Clone, Copy)]
pub struct Days {
    pub today: NaiveDate,
    pub cutoff: NaiveDate,
}

#[derive(Deserialize)]
pub struct Receipt {
    pub page_code: String,
    pub end_date: NaiveDate,
    pub address: Option<String>,
}

pub async fn is_ready(db: &D1Database) -> Result<()> {
    db.prepare("SELECT EXISTS(SELECT revision FROM pages), EXISTS(SELECT 1 FROM payments)")
        .run()
        .await?;
    Ok(())
}

const PAGE_COLUMNS: &str =
    "SELECT code, address, content, key_hash, revision, last_changed_on, end_date FROM pages";

pub async fn page_by_code(db: &D1Database, code: &str) -> Result<Option<Page>> {
    db.prepare(format!("{PAGE_COLUMNS} WHERE code = ?"))
        .bind(&[string(code)])?
        .first(None)
        .await
}

pub async fn page_by_address(db: &D1Database, address: &str) -> Result<Option<Page>> {
    db.prepare(format!("{PAGE_COLUMNS} WHERE address = ?"))
        .bind(&[string(address)])?
        .first(None)
        .await
}

/// A page that is due for removal no longer holds its address, even before
/// the daily cleanup has run. Run this in the batch that takes the address.
fn free_address(db: &D1Database, address: &str, days: Days) -> Result<D1PreparedStatement> {
    db.prepare(
        "DELETE FROM pages
         WHERE address = ?1 AND (end_date <= ?2 OR (end_date IS NULL AND last_changed_on <= ?2))",
    )
    .bind(&[string(address), date(days.cutoff)])
}

/// False when the code, the address or the attempt is already in use.
pub async fn create_page(
    db: &D1Database,
    code: &str,
    attempt_hash: &str,
    page: &Saved<'_>,
    days: Days,
) -> Result<bool> {
    let insert = db
        .prepare(
            "INSERT INTO pages (code, last_changed_on, address, content, key_hash, attempt_hash)
             SELECT ?1, ?2, ?3, ?4, ?5, ?6
             WHERE NOT EXISTS (SELECT 1 FROM payments WHERE page_code = ?1)
             ON CONFLICT DO NOTHING",
        )
        .bind(&[
            string(code),
            date(days.today),
            string(page.address),
            string(page.content),
            string(page.key_hash),
            string(attempt_hash),
        ])?;
    let results = db
        .batch(vec![free_address(db, page.address, days)?, insert])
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
pub async fn retry_page(
    db: &D1Database,
    attempt_hash: &str,
    page: &Saved<'_>,
    days: Days,
) -> Result<Option<Retried>> {
    let exists = db
        .prepare(
            "SELECT 1 AS found FROM pages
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
            "UPDATE OR IGNORE pages
             SET address = ?1, content = ?2, key_hash = ?3, last_changed_on = ?4,
                 revision = revision + 1
             WHERE attempt_hash = ?5 AND end_date IS NULL AND last_changed_on > ?6
             RETURNING code, revision",
        )
        .bind(&[
            string(page.address),
            string(page.content),
            string(page.key_hash),
            date(days.today),
            string(attempt_hash),
            date(days.cutoff),
        ])?;
    let results = db
        .batch(vec![free_address(db, page.address, days)?, update])
        .await?;
    Ok(second(&results)?.results::<Retried>()?.pop())
}

/// Saves only over the revision the couple started from. A published page keeps
/// its address. False means nothing was written.
pub async fn update_page(
    db: &D1Database,
    code: &str,
    revision: u32,
    page: &Saved<'_>,
    days: Days,
) -> Result<bool> {
    let update = db
        .prepare(
            "UPDATE OR IGNORE pages
             SET address = ?1, content = ?2, last_changed_on = ?3, revision = revision + 1
             WHERE code = ?4 AND key_hash = ?5 AND revision = ?6
               AND ((end_date IS NULL AND last_changed_on > ?7)
                    OR (end_date >= ?3 AND address = ?1))",
        )
        .bind(&[
            string(page.address),
            string(page.content),
            date(days.today),
            string(code),
            string(page.key_hash),
            JsValue::from(revision),
            date(days.cutoff),
        ])?;
    let results = db
        .batch(vec![free_address(db, page.address, days)?, update])
        .await?;
    Ok(changes(second(&results)?)? == 1)
}

#[derive(Deserialize)]
struct AddressRow {
    address: String,
}

/// Which of these addresses belong to a page that is still kept.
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
            "SELECT address FROM pages
             WHERE NOT coalesce(end_date <= ?1, last_changed_on <= ?1)
               AND address IN ({places})"
        ))
        .bind(&values)?
        .all()
        .await?
        .results::<AddressRow>()?;
    Ok(rows.into_iter().map(|row| row.address).collect())
}

pub async fn page_dates(db: &D1Database, code: &str) -> Result<Option<PageDates>> {
    let page = db
        .prepare("SELECT last_changed_on, end_date FROM pages WHERE code = ?")
        .bind(&[string(code)])?
        .first::<DatesRow>(None)
        .await?;
    Ok(page.map(|page| PageDates {
        last_changed_on: page.last_changed_on,
        end_date: page.end_date,
    }))
}

fn receipt_query(db: &D1Database, transaction: &str) -> Result<D1PreparedStatement> {
    // The transaction_number column uses NOCASE for both lookups and uniqueness.
    db.prepare(
        "SELECT payments.page_code, payments.end_date, pages.address
         FROM payments LEFT JOIN pages ON pages.code = payments.page_code
         WHERE payments.transaction_number = ?",
    )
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
    let results = db
        .batch(vec![insert, receipt_query(db, transaction)?])
        .await?;
    Ok(second(&results)?.results::<Receipt>()?.pop())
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

/// The result of the second statement of a two statement batch.
fn second(results: &[D1Result]) -> Result<&D1Result> {
    match results {
        [_, second] => Ok(second),
        _ => Err(Error::RustError("Unexpected batch result".into())),
    }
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
