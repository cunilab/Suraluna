//! Everything Suraluna keeps in D1.

mod batch;
mod bindings;
pub mod invitations;
pub mod payments;

use worker::{D1Database, Result};

/// Fails when the database does not have the latest tables.
pub async fn is_ready(db: &D1Database) -> Result<()> {
    db.prepare("SELECT EXISTS(SELECT revision FROM invitations), EXISTS(SELECT invitation_code FROM payments)")
        .run()
        .await?;
    Ok(())
}
