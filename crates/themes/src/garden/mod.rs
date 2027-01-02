//! The look called `garden`: its templates, and how they are filled.

mod countdown;
mod events;
mod names;
mod people;
mod render;
mod system_pages;

pub use render::render;
pub use system_pages::{closed_page, failed_page, not_found_page};
