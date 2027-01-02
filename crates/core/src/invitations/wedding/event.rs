//! One event of a wedding, such as the ceremony or the reception.

use super::map_link::{MAP_MAX, google_maps_link};
use crate::invitations::calendar::{parse_date, parse_time};
use crate::invitations::field_error::{ErrorCode, FieldError};
use crate::invitations::text_check::Checker;
use serde::{Deserialize, Serialize};

pub const EVENT_NAME_MAX: usize = 40;
pub const PLACE_MAX: usize = 60;
pub const LOCATION_MAX: usize = 200;
pub const LOCATION_LINES_MAX: usize = 4;

#[cfg_attr(test, derive(ts_rs::TS))]
#[derive(Clone, Debug, PartialEq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct Event {
    pub name: String,
    pub date: String,
    pub start: String,
    /// Empty when the event has no set end. A time before the start is on the
    /// next day.
    pub end: String,
    pub place: String,
    pub address: String,
    pub map: String,
}

impl Event {
    pub(crate) fn check(&mut self, key: &str, errors: &mut Vec<FieldError>) {
        let mut check = Checker::new(key, errors);
        check.text("name", &mut self.name, EVENT_NAME_MAX, true);
        check.text("place", &mut self.place, PLACE_MAX, true);

        self.address = self.address.replace("\r\n", "\n");
        check.lines(
            "address",
            &mut self.address,
            LOCATION_MAX,
            LOCATION_LINES_MAX,
        );

        if self.date.is_empty() {
            check.fail("date", ErrorCode::Required);
        } else if parse_date(&self.date).is_none() {
            check.fail("date", ErrorCode::InvalidDate);
        }
        let start = parse_time(&self.start);
        if self.start.is_empty() {
            check.fail("start", ErrorCode::Required);
        } else if start.is_none() {
            check.fail("start", ErrorCode::InvalidTime);
        }
        if !self.end.is_empty() {
            match parse_time(&self.end) {
                None => check.fail("end", ErrorCode::InvalidTime),
                Some(end) if start == Some(end) => check.fail("end", ErrorCode::EndEqualsStart),
                Some(_) => {}
            }
        }

        if check.text("map", &mut self.map, MAP_MAX, false) && !self.map.is_empty() {
            match google_maps_link(&self.map) {
                Some(link) if link.chars().count() <= MAP_MAX => self.map = link,
                _ => check.fail("map", ErrorCode::InvalidMapLink),
            }
        }
    }
}
