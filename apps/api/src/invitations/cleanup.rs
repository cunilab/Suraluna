//! The daily removal of invitations whose time is over.

use crate::clock::day_at;
use suraluna_core::invitations::lifecycle::deletion_cutoff;
use worker::worker_sys::ScheduledEvent;
use worker::{Env, Result};

pub async fn run(env: &Env, event: &ScheduledEvent) -> Result<usize> {
    let today = day_at(event.scheduled_time()? as i64)?;
    let Some(cutoff) = deletion_cutoff(today) else {
        return Ok(0);
    };
    suraluna_store::invitations::delete_due(&env.d1("DB")?, cutoff).await
}
