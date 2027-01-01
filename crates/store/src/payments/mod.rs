//! The payments table. See README.md.

mod confirm;
mod receipt;

pub use confirm::confirm;
pub use receipt::{Receipt, receipt};
