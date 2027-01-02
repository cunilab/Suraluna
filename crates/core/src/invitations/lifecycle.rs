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
        match self.end_date {
            Some(end_date) => published_state(end_date, today),
            None if is_due(self.last_changed_on, today) => InvitationState::Deleted,
            None => InvitationState::Draft,
        }
    }
}

/// The state of an invitation that was published through `end_date`.
pub fn published_state(end_date: NaiveDate, today: NaiveDate) -> InvitationState {
    if is_due(end_date, today) {
        InvitationState::Deleted
    } else if today <= end_date {
        InvitationState::Online { end_date }
    } else {
        InvitationState::Closed
    }
}

fn is_due(last_day: NaiveDate, today: NaiveDate) -> bool {
    deletion_cutoff(today).is_some_and(|cutoff| last_day <= cutoff)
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
    fn a_published_invitation_changes_on_its_border_days() {
        let end_date = day(10, 15);
        let online = InvitationState::Online { end_date };
        for (today, state) in [
            (day(10, 15), online),
            (day(10, 16), InvitationState::Closed),
            (day(11, 14), InvitationState::Closed),
            (day(11, 15), InvitationState::Deleted),
        ] {
            assert_eq!(published_state(end_date, today), state, "{today}");
        }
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
