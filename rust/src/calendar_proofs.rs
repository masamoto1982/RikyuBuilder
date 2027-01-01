//! RB-VER-005-K — the calendar and the clock, for Kani.
//!
//! The years are those a date is typed in, 0000 to 9999, with the days of the
//! 400 years before and after; the clock's laws hold for every `i64`.

use super::*;

/// The days in a month as a calendar on the wall has them.
fn days_on_the_wall(year: i64, month: i64) -> i64 {
    let leap = year % 4 == 0 && (year % 100 != 0 || year % 400 == 0);
    match month {
        2 if leap => 29,
        2 => 28,
        4 | 6 | 9 | 11 => 30,
        _ => 31,
    }
}

fn any_date() -> (i64, i64, i64) {
    let (year, month, day): (i16, u8, u8) = (kani::any(), kani::any(), kani::any());
    let (year, month, day) = (i64::from(year), i64::from(month), i64::from(day));
    kani::assume((-400..=10_399).contains(&year) && (1..=12).contains(&month) && day >= 1 && day <= days_on_the_wall(year, month));
    (year, month, day)
}

/// Tomorrow's number is today's and one: with the date of day 0, this fixes them all.
#[kani::proof]
fn days_are_counted_one_by_one() {
    let (year, month, day) = any_date();
    let tomorrow = if day < days_on_the_wall(year, month) {
        (year, month, day + 1)
    } else if month < 12 {
        (year, month + 1, 1)
    } else {
        (year + 1, 1, 1)
    };
    assert_eq!(days_from_civil(tomorrow.0, tomorrow.1, tomorrow.2), days_from_civil(year, month, day) + 1);
    assert_eq!(days_from_civil(1970, 1, 1), 0);
}

#[kani::proof]
fn a_date_comes_back_from_its_number() {
    let (year, month, day) = any_date();
    assert_eq!(civil_from_days(days_from_civil(year, month, day)), (year, month, day));
}

#[kani::proof]
fn only_the_days_of_the_calendar_are_dates() {
    let (year, month, day): (i16, i8, i8) = (kani::any(), kani::any(), kani::any());
    let (year, month, day) = (i64::from(year), i64::from(month), i64::from(day));
    kani::assume((-400..=10_399).contains(&year));
    let on_the_wall = (1..=12).contains(&month) && day >= 1 && day <= days_on_the_wall(year, month);
    assert_eq!(valid_date(year, month, day), on_the_wall);
}

/// No day a date is named for overflows, however far off.
#[kani::proof]
fn a_day_far_off_is_named_without_overflow() {
    let days: i64 = kani::any();
    kani::assume(days >= -MAX_DAYS && days <= MAX_DAYS);
    let (_, month, day) = civil_from_days(days);
    assert!((1..=12).contains(&month) && (1..=31).contains(&day));
}

/// Every reading of a clock, whatever numbers are typed, and back.
#[kani::proof]
fn a_clock_reading_comes_back_from_its_seconds() {
    let (hour, minute, second): (i64, i64, i64) = (kani::any(), kani::any(), kani::any());
    match seconds_of_clock(hour, minute, second) {
        Some(seconds) => {
            assert!((0..SECONDS_PER_DAY).contains(&seconds));
            assert_eq!(clock_of_seconds(seconds), (hour, minute, second));
        }
        None => assert!(hour < 0 || hour > 23 || minute < 0 || minute > 59 || second < 0 || second > 59),
    }
}
