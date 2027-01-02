//! Safe HTML from templates and typed text.

/// Safe for element text and for quoted attribute values.
pub(crate) fn escape(text: &str) -> String {
    let mut out = String::with_capacity(text.len());
    for c in text.chars() {
        match c {
            '&' => out.push_str("&amp;"),
            '<' => out.push_str("&lt;"),
            '>' => out.push_str("&gt;"),
            '"' => out.push_str("&quot;"),
            '\'' => out.push_str("&#39;"),
            _ => out.push(c),
        }
    }
    out
}

/// Replaces every `{{name}}` of a template. One pass, so text that looks like a
/// placeholder is never filled again. None for a name without a value.
pub(crate) fn fill(template: &str, value: impl Fn(&str) -> Option<String>) -> Option<String> {
    replace(template, "{{", "}}", value)
}

/// Replaces every `{name}` of a message, in the same single pass.
pub(crate) fn format(message: &str, values: &[(&str, &str)]) -> Option<String> {
    replace(message, "{", "}", |name| {
        let (_, value) = values.iter().find(|(key, _)| *key == name)?;
        Some((*value).to_owned())
    })
}

fn replace(
    template: &str,
    open: &str,
    close: &str,
    value: impl Fn(&str) -> Option<String>,
) -> Option<String> {
    let mut out = String::with_capacity(template.len() * 2);
    let mut rest = template;
    while let Some((before, after)) = rest.split_once(open) {
        let (name, after) = after.split_once(close)?;
        out.push_str(before);
        out.push_str(&value(name)?);
        rest = after;
    }
    out.push_str(rest);
    Some(out)
}
