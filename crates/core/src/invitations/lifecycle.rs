//! The life of an invitation: draft, online, closed, deleted.

use chrono::{Days, NaiveDate};

/// Whole days an invitation is kept after its end date or last draft change.
pub const KEEP_DAYS: u64 = 30;

/// The last day from which 30 whole subsequent calendar days have passed.
pub fn deletion_cutoff(today: NaiveDate) -> Option<NaiveDate> {
    today.checked_sub_days(Days::new(KEEP_DAYS + 1))
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum InvitationState {
    Draft,
    Online { end_date: NaiveDate },
    Closed,
    Deleted,
}

pub struct InvitationDates {
    pub last_changed_on: NaiveDate,
    pub end_date: Option<NaiveDate>,
}

impl InvitationDates {
    pub fn state_on(&self, today: NaiveDate) -> InvitationState {
        let last_day = self.end_date.unwrap_or(self.last_changed_on);
        if deletion_cutoff(today).is_some_and(|cutoff| last_day <= cutoff) {
            return InvitationState::Deleted;
        }
        match self.end_date {
            None => InvitationState::Draft,
            Some(end_date) if today <= end_date => InvitationState::Online { end_date },
            Some(_) => InvitationState::Closed,
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::invitations::calendar::jakarta_day;

    fn day(month: u32, day: u32) -> NaiveDate {
        NaiveDate::from_ymd_opt(2026, month, day).unwrap()
    }

    #[test]
    fn online_through_the_last_second_of_the_jakarta_end_date() {
        let invitation = InvitationDates {
            last_changed_on: day(7, 15),
            end_date: Some(day(10, 15)),
        };
        let last_second = day(10, 15)
            .and_hms_opt(16, 59, 59)
            .unwrap()
            .and_utc()
            .timestamp_millis();
        let last_online_day = jakarta_day(last_second).unwrap();
        let first_closed_day = jakarta_day(last_second + 1000).unwrap();
        assert_eq!(last_online_day, day(10, 15));
        assert_eq!(first_closed_day, day(10, 16));
        assert_eq!(
            invitation.state_on(last_online_day),
            InvitationState::Online {
                end_date: day(10, 15)
            }
        );
        assert_eq!(
            invitation.state_on(first_closed_day),
            InvitationState::Closed
        );
    }

    #[test]
    fn thirty_whole_days_after_the_anchor_are_kept() {
        let invitation = InvitationDates {
            last_changed_on: day(7, 15),
            end_date: Some(day(10, 15)),
        };
        assert_eq!(invitation.state_on(day(11, 14)), InvitationState::Closed);
        assert_eq!(invitation.state_on(day(11, 15)), InvitationState::Deleted);

        let draft = InvitationDates {
            last_changed_on: day(10, 15),
            end_date: None,
        };
        assert_eq!(draft.state_on(day(10, 15)), InvitationState::Draft);
        assert_eq!(draft.state_on(day(11, 14)), InvitationState::Draft);
        assert_eq!(draft.state_on(day(11, 15)), InvitationState::Deleted);
    }
}
