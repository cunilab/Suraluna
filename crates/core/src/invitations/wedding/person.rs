//! The groom or the bride.

use crate::invitations::field_error::FieldError;
use crate::invitations::text_check::Checker;
use serde::{Deserialize, Serialize};

pub const CALL_NAME_MAX: usize = 30;
pub const FULL_NAME_MAX: usize = 60;
pub const NAME_WORD_MAX: usize = 24;
pub const PARENTS_MAX: usize = 120;

#[cfg_attr(test, derive(ts_rs::TS))]
#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Person {
    pub call: String,
    pub full: String,
    pub parents: String,
}

impl Person {
    pub(crate) fn check(&mut self, key: &str, errors: &mut Vec<FieldError>) {
        let mut check = Checker::new(key, errors);
        check.text("call", &mut self.call, CALL_NAME_MAX, true);
        check.text("full", &mut self.full, FULL_NAME_MAX, true);
        check.words("call", &self.call, NAME_WORD_MAX);
        check.words("full", &self.full, NAME_WORD_MAX);
        check.text("parents", &mut self.parents, PARENTS_MAX, false);
    }
}
