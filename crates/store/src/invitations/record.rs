//! A row, and what a save writes.

use chrono::NaiveDate;
use serde::Deserialize;
use suraluna_core::invitations::lifecycle::InvitationDates;

#[derive(Deserialize)]
pub struct Invitation {
    pub code: String,
    pub address: Option<String>,
    pub content: Option<String>,
    pub key_hash: Option<String>,
    pub revision: u32,
    last_changed_on: NaiveDate,
    end_date: Option<NaiveDate>,
}

impl Invitation {
    pub fn dates(&self) -> InvitationDates {
        InvitationDates {
            last_changed_on: self.last_changed_on,
            end_date: self.end_date,
        }
    }
}

/// What a customer saves.
pub struct Saved<'a> {
    pub address: &'a str,
    pub content: &'a str,
    pub key_hash: &'a str,
}

/// The day of a save, and the last day from which invitations are already due
/// for removal.
#[derive(Clone, Copy)]
pub struct Days {
    pub today: NaiveDate,
    pub cutoff: NaiveDate,
}
