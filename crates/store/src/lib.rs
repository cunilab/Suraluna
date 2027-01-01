use worker::{D1Database, Result};

pub async fn is_ready(db: &D1Database) -> Result<bool> {
    let ready = db
        .prepare("SELECT id AS ready FROM app_health WHERE id = 1")
        .first::<u32>(Some("ready"))
        .await?;
    Ok(ready == Some(1))
}
