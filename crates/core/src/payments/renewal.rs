//! The end date a confirmed payment gives an invitation.

use super::offer::end_date;
use crate::invitations::lifecycle::InvitationState;
use chrono::NaiveDate;

/// A draft or closed invitation starts on the day of confirmation, an online
/// one is extended from its end date. None for a deleted one.
pub fn paid_through(state: InvitationState, confirmed_on: NaiveDate) -> Option<NaiveDate> {
    match state {
        InvitationState::Draft | InvitationState::Closed => end_date(confirmed_on),
        InvitationState::Online { end_date: current } => end_date(current),
        InvitationState::Deleted => None,
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::invitations::lifecycle::InvitationDates;

    fn day(month: u32, day: u32) -> NaiveDate {
        NaiveDate::from_ymd_opt(2026, month, day).unwrap()
    }

    #[test]
    fn confirming_payment_uses_the_end_date_only_while_online() {
        let mut invitation = InvitationDates {
            last_changed_on: day(4, 15),
            end_date: None,
        };
        let paid_on =
            |invitation: &InvitationDates, today| paid_through(invitation.state_on(today), today);
        assert_eq!(paid_on(&invitation, day(4, 15)), Some(day(7, 15)));
        invitation.end_date = Some(day(7, 15));
        for (confirmed_on, new_end) in [
            (day(7, 1), Some(day(10, 15))),
            (day(7, 15), Some(day(10, 15))),
            (day(7, 16), Some(day(10, 16))),
            (day(8, 14), Some(day(11, 14))),
            (day(8, 15), None),
        ] {
            assert_eq!(paid_on(&invitation, confirmed_on), new_end);
        }
    }
}
