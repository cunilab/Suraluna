//! The page guests open, and its looks. See README.md.

mod dates;
pub mod garden;
mod html;
pub mod messages;

/// The policy every page of a look is made for: no inline script or style and
/// nothing from another site.
pub const CONTENT_SECURITY_POLICY: &str = "default-src 'none'; style-src 'self'; script-src 'self'; \
     font-src 'self'; img-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";
