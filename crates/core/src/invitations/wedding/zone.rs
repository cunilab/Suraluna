//! The three time zones of Indonesia.

use serde::{Deserialize, Serialize};

#[cfg_attr(test, derive(ts_rs::TS))]
#[derive(Clone, Copy, Debug, Serialize, Deserialize)]
#[allow(clippy::upper_case_acronyms)]
pub enum Zone {
    WIB,
    WITA,
    WIT,
}

impl Zone {
    pub fn offset_hours(self) -> i64 {
        match self {
            Self::WIB => 7,
            Self::WITA => 8,
            Self::WIT => 9,
        }
    }

    pub fn label(self) -> &'static str {
        match self {
            Self::WIB => "WIB",
            Self::WITA => "WITA",
            Self::WIT => "WIT",
        }
    }
}
