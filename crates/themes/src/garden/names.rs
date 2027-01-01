//! The couple's names in large lettering. A word never breaks inside, so the
//! letters shrink until the longest word fits.

use crate::themes::html::escape;

/// The largest `.nN` rule in the stylesheet.
const WIDEST_WORD_EM: u32 = 40;

/// The width of a word in the name lettering, in hundredths of an em: measured
/// widths of the italic letters, rounded up.
fn word_width(word: &str) -> u32 {
    word.chars()
        .map(|c| match c {
            'W' => 85,
            'M' => 76,
            'm' | 'w' => 70,
            'f' | 'i' | 'j' | 'l' | 't' | 'I' | 'J' | '.' | ',' | '\'' | '-' => 33,
            'c' | 'e' | 'r' | 's' | 'z' => 36,
            '0'..='9' => 46,
            c if c.is_lowercase() => 47,
            c if c.is_uppercase() => 68,
            _ => 125,
        })
        .sum()
}

/// The class that holds the width of the longest word of a name.
pub(super) fn width_class(name: &str) -> u32 {
    name.split_whitespace()
        .map(|word| word_width(word).div_ceil(100))
        .max()
        .unwrap_or(1)
        .clamp(1, WIDEST_WORD_EM)
}

/// Words that cannot break inside.
pub(super) fn words(name: &str) -> String {
    name.split_whitespace()
        .map(|word| format!("<span class=\"w\">{}</span>", escape(word)))
        .collect::<Vec<_>>()
        .join(" ")
}

pub(super) fn name_block(name: &str, width: u32) -> String {
    format!("<span class=\"nm n{width}\">{}</span>", words(name))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_longest_word_decides_the_size() {
        assert_eq!(width_class("Raka"), 3);
        assert_eq!(width_class("Anindya Kusumawardhani"), 7);
        assert_eq!(width_class(&"W".repeat(30)), 26);
        assert_eq!(width_class(&"🎉".repeat(60)), WIDEST_WORD_EM);
    }
}
