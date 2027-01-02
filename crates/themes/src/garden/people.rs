//! The groom or the bride on the page.

use super::names::{width_class, words};
use crate::html::escape;
use suraluna_core::invitations::wedding::person::Person;

pub(super) fn person(person: &Person, role: &str) -> String {
    let long = if person.full.chars().count() > 20 {
        " long"
    } else {
        ""
    };
    let mut out = format!(
        "<div class=\"person\">\n<h3 class=\"nm pname{long} n{}\">{}</h3>\n<p class=\"role\">{}</p>\n",
        width_class(&person.full),
        words(&person.full),
        escape(role)
    );
    if !person.parents.is_empty() {
        out.push_str(&format!("<p>{}</p>\n", escape(&person.parents)));
    }
    out.push_str("</div>");
    out
}
