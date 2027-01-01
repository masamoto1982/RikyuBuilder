//! The proleptic Gregorian calendar and the clock, in whole days and seconds.

pub const SECONDS_PER_DAY: i64 = 86_400;

/// The most days from 1970-01-01 a date is named for: past it a whole number
/// has no exact float, and the calendar no use.
pub const MAX_DAYS: i64 = (1 << 53) - 1;

/// The days from 1970-01-01 to `year-month-day`, `month` from 1 to 12.
pub fn days_from_civil(year: i64, month: i64, day: i64) -> i64 {
    let y = if month <= 2 { year - 1 } else { year };
    let era = y.div_euclid(400);
    let year_of_era = y.rem_euclid(400);
    let month_from_march = if month > 2 { month - 3 } else { month + 9 };
    let day_of_year = (153 * month_from_march + 2) / 5 + day - 1;
    let day_of_era = year_of_era * 365 + year_of_era / 4 - year_of_era / 100 + day_of_year;
    era * 146_097 + day_of_era - 719_468
}

/// The date `days` after 1970-01-01, as its year, month and day.
pub fn civil_from_days(days: i64) -> (i64, i64, i64) {
    let z = days + 719_468;
    let era = z.div_euclid(146_097);
    let day_of_era = z.rem_euclid(146_097);
    let year_of_era = (day_of_era - day_of_era / 1460 + day_of_era / 36_524 - day_of_era / 146_096) / 365;
    let day_of_year = day_of_era - (365 * year_of_era + year_of_era / 4 - year_of_era / 100);
    let month_from_march = (5 * day_of_year + 2) / 153;
    let day = day_of_year - (153 * month_from_march + 2) / 5 + 1;
    let month = if month_from_march < 10 { month_from_march + 3 } else { month_from_march - 9 };
    (year_of_era + era * 400 + i64::from(month <= 2), month, day)
}

pub fn days_in_month(year: i64, month: i64) -> i64 {
    let (next_year, next) = if month == 12 { (year + 1, 1) } else { (year, month + 1) };
    days_from_civil(next_year, next, 1) - days_from_civil(year, month, 1)
}

pub fn valid_date(year: i64, month: i64, day: i64) -> bool {
    (1..=12).contains(&month) && day >= 1 && day <= days_in_month(year, month)
}

/// Seconds since midnight, or None when the clock shows no such time.
pub fn seconds_of_clock(hour: i64, minute: i64, second: i64) -> Option<i64> {
    let shown = (0..=23).contains(&hour) && (0..=59).contains(&minute) && (0..=59).contains(&second);
    shown.then(|| hour * 3600 + minute * 60 + second)
}

/// The clock's hour, minute and second at `second` of the day.
pub fn clock_of_seconds(second: i64) -> (i64, i64, i64) {
    (second / 3600, second / 60 % 60, second % 60)
}

#[cfg(kani)]
#[path = "calendar_proofs.rs"]
mod proofs;
