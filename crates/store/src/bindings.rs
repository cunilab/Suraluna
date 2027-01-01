//! Values bound to statements.

use chrono::NaiveDate;
use worker::wasm_bindgen::JsValue;

pub(crate) fn string(value: &str) -> JsValue {
    JsValue::from_str(value)
}

pub(crate) fn date(value: NaiveDate) -> JsValue {
    string(&value.to_string())
}
