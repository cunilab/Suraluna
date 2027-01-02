//! Writes `packages/contract/index.ts`: what the website and the scripts need to
//! know of these rules. Run `pnpm contract` after changing them; `cargo test`
//! fails while the file is old.
//!
//! ts-rs makes the types, so a changed field or code reaches TypeScript by
//! itself. It only does types, so the values are written here.

use crate::api_error::ApiError;
use crate::invitations::field_error::{ErrorCode, FieldError};
use crate::invitations::language::Language;
use crate::invitations::wedding::content::WeddingContent;
use crate::invitations::wedding::event::{self, Event};
use crate::invitations::wedding::map_link::MAP_MAX;
use crate::invitations::wedding::person::{self, Person};
use crate::invitations::wedding::zone::Zone;
use crate::invitations::{address, calendar, lifecycle};
use crate::payments::offer;
use ts_rs::{Config, TS};

const PATH: &str = concat!(
    env!("CARGO_MANIFEST_DIR"),
    "/../../packages/contract/index.ts"
);

fn contract() -> String {
    let cfg = Config::new();
    let mut out =
        String::from("// generated, do not edit. Made from crates/core: run `pnpm contract`.\n");

    // A union of names becomes a list, and the type of what the list holds.
    for (list, name, union) in [
        ("LANGUAGES", "Language", Language::inline(&cfg)),
        ("ZONES", "Zone", Zone::inline(&cfg)),
        ("ERROR_CODES", "ErrorCode", ErrorCode::inline(&cfg)),
        ("API_ERRORS", "ApiError", ApiError::inline(&cfg)),
    ] {
        let values = union.replace(" | ", ", ");
        out += &format!(
            "\nexport const {list} = [{values}] as const;\nexport type {name} = (typeof {list})[number];\n"
        );
    }

    for declaration in [
        Person::decl(&cfg),
        Event::decl(&cfg),
        WeddingContent::decl(&cfg),
        FieldError::decl(&cfg),
    ] {
        out += &format!("\nexport {declaration}\n");
    }

    let reserved = address::RESERVED
        .iter()
        .map(|word| format!("  \"{word}\",\n"))
        .collect::<String>();
    out += &format!(
        r#"
/** The local base host: guests open `<address>.<BASE_HOST>`. */
export const BASE_HOST = "{host}";
/**
 * The address guests open, without the protocol: `<address>.<host>`, or
 * `<host>/<address>` in an environment whose form is `path`.
 */
export const guestAddress = (
  address: string,
  host: string = BASE_HOST,
  form: string = "host",
) => (form === "path" ? `${{host}}/${{address}}` : `${{address}}.${{host}}`);
export const ADDRESS_MIN = {min};
export const ADDRESS_MAX = {max};
export const RESERVED_ADDRESSES = [
{reserved}] as const;

/** Longest texts, in characters, by the field they belong to. */
export const LIMITS = {{
  person: {{ call: {call}, full: {full}, parents: {parents}, word: {word} }},
  event: {{
    name: {name},
    place: {place},
    address: {location},
    addressLines: {lines},
    map: {map},
  }},
}} as const;

export const PRICE_IDR = {price};
/** Calendar months a payment buys. */
export const ACCESS_MONTHS = {months};
/** Whole days an invitation is kept after its end date or last draft change. */
export const KEEP_DAYS = {keep};
/** The days of every rule are counted in Jakarta. */
export const JAKARTA_OFFSET_HOURS = {offset};
"#,
        host = address::BASE_HOST,
        min = address::MIN,
        max = address::MAX,
        call = person::CALL_NAME_MAX,
        full = person::FULL_NAME_MAX,
        parents = person::PARENTS_MAX,
        word = person::NAME_WORD_MAX,
        name = event::EVENT_NAME_MAX,
        place = event::PLACE_MAX,
        location = event::LOCATION_MAX,
        lines = event::LOCATION_LINES_MAX,
        map = MAP_MAX,
        price = offer::PRICE_IDR,
        months = offer::ACCESS_MONTHS,
        keep = lifecycle::KEEP_DAYS,
        offset = calendar::JAKARTA_OFFSET_HOURS,
    );
    out
}

#[test]
fn the_contract_is_current() {
    let written = std::fs::read_to_string(PATH).unwrap_or_default();
    assert!(
        written == contract(),
        "packages/contract/index.ts is old: run `pnpm contract`"
    );
}

#[test]
#[ignore = "writes the file; run it with `pnpm contract`"]
fn write_contract() {
    std::fs::write(PATH, contract()).unwrap();
}
