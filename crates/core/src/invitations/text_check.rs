//! The checks every typed text goes through.

use super::field_error::{ErrorCode, FieldError};

pub(crate) struct Checker<'a> {
    prefix: &'a str,
    errors: &'a mut Vec<FieldError>,
}

impl<'a> Checker<'a> {
    pub fn new(prefix: &'a str, errors: &'a mut Vec<FieldError>) -> Self {
        Self { prefix, errors }
    }

    pub fn fail(&mut self, field: &str, code: ErrorCode) {
        self.fail_over(field, code, None);
    }

    /// One message per field is enough.
    fn fail_over(&mut self, field: &str, code: ErrorCode, max: Option<usize>) {
        let field = format!("{}.{field}", self.prefix);
        if !self.errors.iter().any(|error| error.field == field) {
            self.errors.push(FieldError { field, code, max });
        }
    }

    /// One line of text, trimmed. False if it failed.
    pub fn text(&mut self, field: &str, value: &mut String, max: usize, required: bool) -> bool {
        trim(value);
        if value.contains(['\n', '\r']) {
            self.fail(field, ErrorCode::OneLine);
        } else if value.chars().any(is_forbidden) {
            self.fail(field, ErrorCode::ForbiddenCharacter);
        } else if required && value.is_empty() {
            self.fail(field, ErrorCode::Required);
        } else if value.chars().count() > max {
            self.fail_over(field, ErrorCode::TooLong, Some(max));
        } else {
            return true;
        }
        false
    }

    /// Required text that may have a few lines.
    pub fn lines(&mut self, field: &str, value: &mut String, max: usize, max_lines: usize) {
        trim(value);
        if value.chars().any(|c| c != '\n' && is_forbidden(c)) {
            self.fail(field, ErrorCode::ForbiddenCharacter);
        } else if value.is_empty() {
            self.fail(field, ErrorCode::Required);
        } else if value.chars().count() > max {
            self.fail_over(field, ErrorCode::TooLong, Some(max));
        } else if value.split('\n').count() > max_lines {
            self.fail_over(field, ErrorCode::TooManyLines, Some(max_lines));
        }
    }

    /// Text shown large never breaks inside a word, so one word must stay
    /// readable.
    pub fn words(&mut self, field: &str, value: &str, max: usize) {
        if value
            .split_whitespace()
            .any(|word| word.chars().count() > max)
        {
            self.fail_over(field, ErrorCode::WordTooLong, Some(max));
        }
    }
}

fn trim(value: &mut String) {
    let trimmed = value.trim();
    if trimmed.len() != value.len() {
        *value = trimmed.to_owned();
    }
}

/// Control characters and characters that are invisible or change the reading
/// direction. The joiners U+200C and U+200D stay allowed for emoji and scripts.
fn is_forbidden(c: char) -> bool {
    c.is_control()
        || matches!(c,
            '\u{00ad}'
            | '\u{034f}'
            | '\u{061c}'
            | '\u{115f}'
            | '\u{1160}'
            | '\u{180e}'
            | '\u{200b}'
            | '\u{200e}'
            | '\u{200f}'
            | '\u{2028}'..='\u{202e}'
            | '\u{2060}'..='\u{206f}'
            | '\u{3164}'
            | '\u{feff}'
            | '\u{ffa0}'
            | '\u{fff9}'..='\u{fffb}'
            | '\u{e0000}'..='\u{e007f}')
}
