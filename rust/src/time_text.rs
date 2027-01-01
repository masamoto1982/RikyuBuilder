//! Dates and times as they are typed into a shape and as it shows them
//! (SPECIFICATION.md, dates and times). A time zone's rules are the
//! browser's, so its name is read outside.

use crate::calendar::{civil_from_days, clock_of_seconds, days_from_civil, days_in_month, seconds_of_clock, valid_date, MAX_DAYS, SECONDS_PER_DAY};
use crate::rational::{pow10, reduced, round_ratio};
use num_bigint::BigInt;
use num_integer::Integer;
use num_traits::{One, Signed, ToPrimitive};

/// The four kinds of date and time value.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Kind {
    /// Seconds since 1970-01-01 00:00:00 UTC.
    Timestamp,
    /// Seconds since 1970-01-01 00:00:00 on no zone's clock.
    Datetime,
    /// Days since 1970-01-01.
    Date,
    /// Seconds since midnight.
    Time,
}

impl Kind {
    pub fn name(self) -> &'static str {
        match self {
            Kind::Timestamp => "timestamp",
            Kind::Datetime => "datetime",
            Kind::Date => "date",
            Kind::Time => "time",
        }
    }

    pub fn named(name: &str) -> Option<Kind> {
        [Kind::Timestamp, Kind::Datetime, Kind::Date, Kind::Time].into_iter().find(|kind| kind.name() == name)
    }
}

// ------------------------------------------------------------ writing

/// A year as ISO 8601 writes it: four digits, or a sign and more outside 0000 to 9999.
fn year_text(year: i64) -> String {
    match year {
        0..=9999 => format!("{year:04}"),
        _ => format!("{}{:04}", if year < 0 { '-' } else { '+' }, year.abs()),
    }
}

fn date_text(days: i64) -> String {
    let (year, month, day) = civil_from_days(days);
    format!("{}-{month:02}-{day:02}", year_text(year))
}

/// The most digits after the point a second is written with before it is rounded.
const SECOND_DIGITS: usize = 9;

/// How a shape shows the date or time `kind` of `n / d` (`d` positive), or
/// None when it names none: a date that is no whole day, a time of day past
/// midnight, a day too far off to have a name.
pub fn time_text(kind: Kind, n: &BigInt, d: &BigInt) -> Option<String> {
    let named = |days: &BigInt| days.to_i64().filter(|days| days.abs() <= MAX_DAYS);
    if kind == Kind::Date {
        let (days, rest) = n.div_mod_floor(d);
        return if rest == BigInt::ZERO { named(&days).map(date_text) } else { None };
    }
    // To the nearest billionth of a second, a tie to the later.
    let (day, in_day) = n.div_mod_floor(&(d * SECONDS_PER_DAY));
    let (billionths, exact) = round_ratio(&(in_day * pow10(SECOND_DIGITS)), d);
    let (carried, billionths) = billionths.div_mod_floor(&(pow10(SECOND_DIGITS) * SECONDS_PER_DAY));
    let days = named(&(day + carried))?;
    let billionths = billionths.to_i64()?;
    let (second, part) = billionths.div_mod_floor(&1_000_000_000);
    let (hour, minute, second) = clock_of_seconds(second);
    let mark = if exact { "" } else { "≈" };
    let mut clock = format!("{hour:02}:{minute:02}:{second:02}");
    if part != 0 {
        clock.push('.');
        clock.push_str(format!("{part:09}").trim_end_matches('0'));
    }
    match kind {
        Kind::Time => (days == 0).then(|| format!("{mark}{clock}")),
        Kind::Timestamp => Some(format!("{mark}{}T{clock}Z", date_text(days))),
        _ => Some(format!("{mark}{} {clock}", date_text(days))),
    }
}

// ------------------------------------------------------------ reading

/// Digits at the start of `text`, from `least` to `most` of them (as many as
/// there are), and the rest.
fn digits(text: &str, least: usize, most: usize) -> Option<(&str, &str)> {
    let count = text.bytes().take(most).take_while(u8::is_ascii_digit).count();
    (count >= least).then(|| text.split_at(count))
}

/// A few digits as a number.
fn number(digits: &str) -> i64 {
    digits.bytes().fold(0, |sum, digit| sum * 10 + i64::from(digit - b'0'))
}

/// A date's numbers as written, its month and day of `least` digits or more, and the rest.
fn date_at(text: &str, least: usize) -> Option<([&str; 3], &str)> {
    let (year, rest) = digits(text, 4, 4)?;
    let (month, rest) = digits(rest.strip_prefix('-')?, least, 2)?;
    let (day, rest) = digits(rest.strip_prefix('-')?, least, 2)?;
    Some(([year, month, day], rest))
}

/// A clock reading's hour, minute, second and digits after the point, and the rest.
type Clock<'a> = (i64, i64, i64, &'a str);

/// A clock reading as it is written: `9:30`, `09:30:15`, `09:30:15.25`.
fn clock_at(text: &str) -> Option<(Clock<'_>, &str)> {
    let (hour, rest) = digits(text, 1, 2)?;
    let (minute, rest) = digits(rest.strip_prefix(':')?, 2, 2)?;
    let (hour, minute) = (number(hour), number(minute));
    let Some((second, rest)) = rest.strip_prefix(':').and_then(|rest| digits(rest, 2, 2)) else {
        return Some(((hour, minute, 0, ""), rest));
    };
    let (part, rest) = rest.strip_prefix('.').and_then(|rest| digits(rest, 1, usize::MAX)).unwrap_or(("", rest));
    Some(((hour, minute, number(second), part), rest))
}

/// An offset from UTC (`+09:00`) in seconds, `Z` none; None when it is not one, or past 18 hours.
pub fn offset_seconds(text: &str) -> Option<i64> {
    if text == "Z" {
        return Some(0);
    }
    let sign = if text.starts_with('-') { -1 } else { 1 };
    let (hours, rest) = digits(text.strip_prefix(['+', '-'])?, 2, 2)?;
    let (minutes, rest) = digits(rest.strip_prefix(':')?, 2, 2)?;
    let (hours, minutes) = (number(hours), number(minutes));
    (rest.is_empty() && hours <= 18 && minutes <= 59).then_some(sign * (hours * 3600 + minutes * 60))
}

/// Seconds since midnight as a fraction, or None when the clock shows no such time.
fn seconds_of((hour, minute, second, part): Clock) -> Option<(BigInt, BigInt)> {
    let unit = pow10(part.len());
    let fraction = if part.is_empty() { BigInt::ZERO } else { part.parse().ok()? };
    Some((seconds_of_clock(hour, minute, second)? * &unit + fraction, unit))
}

/// The date or time `text` names, as a spreadsheet reads one typed in, and
/// its amount in lowest terms: `2023-12-02`, `12:00`, `2023-12-02 12:00`
/// (`T` in place of the space too), and with `Z` or an offset, an instant.
pub fn read_time(text: &str) -> Option<(Kind, BigInt, BigInt)> {
    let Some((date, rest)) = date_at(text, 2) else {
        let (clock, rest) = clock_at(text)?;
        let (n, d) = seconds_of(clock).filter(|_| rest.is_empty())?;
        let (n, d) = reduced(n, d);
        return Some((Kind::Time, n, d));
    };
    let [year, month, day] = date.map(number);
    if !valid_date(year, month, day) {
        return None;
    }
    let days = days_from_civil(year, month, day);
    if rest.is_empty() {
        return Some((Kind::Date, days.into(), BigInt::one()));
    }
    let (clock, rest) = clock_at(rest.strip_prefix(['T', ' '])?)?;
    let (n, unit) = seconds_of(clock)?;
    let (kind, offset) = if rest.is_empty() { (Kind::Datetime, 0) } else { (Kind::Timestamp, offset_seconds(rest)?) };
    let (n, d) = reduced(BigInt::from(days * SECONDS_PER_DAY - offset) * &unit + n, unit);
    Some((kind, n, d))
}

/// Text shaped as a clock reading, whether or not a clock shows it.
fn clock_like(text: &str) -> Option<(i64, i64, i64)> {
    let (hour, rest) = digits(text, 1, 2)?;
    let (minute, rest) = digits(rest.strip_prefix(':')?, 1, 2)?;
    let (second, rest) = match rest.strip_prefix(':') {
        Some(after) => {
            let (second, rest) = digits(after, 1, 2)?;
            (second, rest.strip_prefix('.').map_or(rest, |part| part.trim_start_matches(|c: char| c.is_ascii_digit())))
        }
        None => ("0", rest),
    };
    let zone = rest.is_empty() || rest == "Z" || {
        let (_, rest) = digits(rest.strip_prefix(['+', '-'])?, 1, 2)?;
        digits(rest.strip_prefix(':')?, 2, 2)?.1.is_empty()
    };
    zone.then(|| (number(hour), number(minute), number(second)))
}

/// Why `text`, which looks like a date or a time, is kept as text rather than
/// read as one; None when it is read as one, or does not look like one at all.
pub fn why_text(text: &str) -> Option<String> {
    if read_time(text).is_some() {
        return None;
    }
    let date = date_at(text, 1).and_then(|(date, rest)| match rest.strip_prefix(['T', ' ']) {
        Some(after) if !after.contains(['\n', '\r', '\u{2028}', '\u{2029}']) => Some((date, Some(after))),
        None if rest.is_empty() => Some((date, None)),
        _ => None,
    });
    let clock = match date {
        Some((_, after)) => after.and_then(clock_like),
        None => Some(clock_like(text)?),
    };
    if let Some((written, after)) = date {
        let [year, month, day] = written.map(number);
        let named = year_text(year);
        if !(1..=12).contains(&month) {
            return Some(format!("Kept as text: there is no month {month}."));
        }
        if day < 1 || day > days_in_month(year, month) {
            return Some(format!("Kept as text: {named}-{month:02} has no day {day}."));
        }
        if written[1].len() < 2 || written[2].len() < 2 {
            return Some(format!("Kept as text: a date is written with two-digit months and days, as {named}-{month:02}-{day:02}."));
        }
        if after.is_some() && clock.is_none() {
            return Some("Kept as text: the time after the date is not one, such as 09:30 or 09:30:15.".to_string());
        }
    }
    let beyond = clock.and_then(|(hour, minute, second)| {
        [("an hour", 23, hour), ("a minute", 59, minute), ("a second", 59, second)].into_iter().find(|&(_, most, shown)| shown > most)
    });
    Some(match beyond {
        Some((part, most, shown)) => format!("Kept as text: {part} is from 0 to {most}, not {shown}."),
        None => "Kept as text: write a date as 2027-01-04, a time as 09:30, or both as 2027-01-04 09:30.".to_string(),
    })
}
