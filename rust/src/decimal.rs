//! How a number is written: exactly, or marked `≈` and rounded
//! (SPECIFICATION.md, how a value is shown).

use crate::rational::{pow10, reduced, round_ratio};
use num_bigint::BigInt;
use num_traits::{Signed, Zero};

/// The significant digits an approximation has unless a shape is too narrow.
pub const SIGNIFICANT: usize = 10;
/// The most significant digits a number is written with in full.
const EXACT_DIGITS: usize = 15;
const MIN_EXPONENT: i64 = -6;
const MAX_EXPONENT: i64 = 14;
/// How far below one a number's first digit is looked for before it is written `≈0`.
const SMALLEST_EXPONENT: i64 = -400;
/// The digits an approximation is rounded from.
const LEADING_DIGITS: i64 = 17;
/// The places after the point of the smallest number written in full: at most
/// fifteen significant digits and an exponent of -6 or more leave twenty, so
/// 10^20 is the greatest denominator, in lowest terms, such a number has.
const EXACT_PLACES: usize = 20;

/// A number to be written rounded.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Approximation {
    pub negative: bool,
    /// The power of ten of its first digit; None below the smallest looked at.
    pub exponent: Option<i64>,
    /// Its first digits, cut.
    pub digits: String,
}

/// Whether `n / d` is 10^e or more, for positive `n` and `d`.
fn at_least(n: &BigInt, d: &BigInt, e: i64) -> bool {
    let by = pow10(e.unsigned_abs() as usize);
    if e >= 0 {
        *n >= d * by
    } else {
        n * by >= *d
    }
}

/// The power of ten of the first digit of `n / d`, both positive.
fn exponent_of(n: &BigInt, d: &BigInt) -> Option<i64> {
    // Within one of the difference of their lengths, counted from the bits.
    let length = |x: &BigInt| (x.bits() as f64 * std::f64::consts::LOG10_2) as i64;
    let mut e = length(n) - length(d);
    while !at_least(n, d, e) {
        e -= 1;
    }
    while at_least(n, d, e + 1) {
        e += 1;
    }
    (e >= SMALLEST_EXPONENT).then_some(e)
}

/// The sign, exponent and first digits of `n / d`, `d` not 0.
pub fn parts_of(n: &BigInt, d: &BigInt) -> Approximation {
    let negative = !n.is_zero() && n.is_negative() != d.is_negative();
    let (n, d) = (n.abs(), d.abs());
    let exponent = if n.is_zero() { None } else { exponent_of(&n, &d) };
    let digits = exponent.map_or(String::new(), |e| {
        let shift = LEADING_DIGITS - 1 - e;
        let by = pow10(shift.unsigned_abs() as usize);
        (if shift >= 0 { n * by / d } else { n / (d * by) }).to_string()
    });
    Approximation { negative, exponent, digits }
}

fn trim_zeros(text: &str) -> &str {
    if text.contains('.') {
        text.trim_end_matches('0').trim_end_matches('.')
    } else {
        text
    }
}

/// `n / 10^places` in decimal, at least one digit before the point.
fn spell(n: &BigInt, places: usize) -> String {
    let digits = format!("{:0>width$}", n.to_string(), width = places + 1);
    if places == 0 {
        return digits;
    }
    let (whole, part) = digits.split_at(digits.len() - places);
    format!("{whole}.{part}")
}

/// The first `count` of `digits` as a number, rounded by the digit after them, a five up.
fn round_digits(digits: &str, count: usize) -> BigInt {
    let shown = digits.len().min(count);
    let kept = format!("{:0<count$}", &digits[..shown]);
    let kept = kept.parse::<BigInt>().unwrap_or_default();
    if digits.as_bytes().get(count).is_some_and(|&next| next >= b'5') {
        kept + 1
    } else {
        kept
    }
}

/// An approximation to `significant` digits, marked: fixed while the exponent
/// is from -6 to 14, else scientific (`≈1.2676506e30`).
pub fn approximate(number: &Approximation, significant: usize) -> String {
    let sign = if number.negative { "-" } else { "" };
    let Some(exponent) = number.exponent else { return "≈0".to_string() };
    if (MIN_EXPONENT..=MAX_EXPONENT).contains(&exponent) {
        let places = (significant as i64 - 1 - exponent).max(0);
        let kept = round_digits(&number.digits, (exponent + 1 + places) as usize);
        return format!("≈{sign}{}", trim_zeros(&spell(&kept, places as usize)));
    }
    let mut mantissa = round_digits(&number.digits, significant);
    let mut e = exponent;
    if mantissa >= pow10(significant) {
        mantissa /= 10;
        e += 1;
    }
    format!("≈{sign}{}e{e}", trim_zeros(&spell(&mantissa, significant - 1)))
}

/// How often `factor` divides `n`, and what is left.
fn strip(n: &BigInt, factor: u32) -> (usize, BigInt) {
    let mut count = 0;
    let mut rest = n.clone();
    while (&rest % factor).is_zero() {
        rest /= factor;
        count += 1;
    }
    (count, rest)
}

/// `n / d`'s decimal in full, both positive, when `d` has no prime factor but 2 and 5.
fn decimal_in_full(n: &BigInt, d: &BigInt) -> Option<String> {
    let (twos, rest) = strip(d, 2);
    let (fives, rest) = strip(&rest, 5);
    if rest != BigInt::from(1) {
        return None;
    }
    let places = twos.max(fives);
    Some(trim_zeros(&spell(&(n * pow10(places) / d), places)).to_string())
}

fn significant_digits(text: &str) -> usize {
    text.replace('.', "").trim_start_matches('0').len()
}

/// `n / d` as a shape writes it, an approximation to `significant` digits. A
/// denominator past 10^20 is taken to be in lowest terms, as every number
/// from a guest is, so it is rounded at once: it can be no decimal of fifteen
/// digits, and reducing a fraction of many thousand digits would take seconds.
pub fn show(n: &BigInt, d: &BigInt, significant: usize) -> String {
    if d.is_zero() {
        return if n.is_zero() { "0/0" } else { "1/0" }.to_string();
    }
    if n.is_zero() {
        return "0".to_string();
    }
    let long = d.abs() > pow10(EXACT_PLACES);
    let (n, d) = if long { (n.clone(), d.clone()) } else { reduced(n.clone(), d.clone()) };
    let parts = parts_of(&n, &d);
    if !long && parts.exponent.is_some_and(|e| (MIN_EXPONENT..=MAX_EXPONENT).contains(&e)) {
        if let Some(exact) = decimal_in_full(&n.abs(), &d).filter(|exact| significant_digits(exact) <= EXACT_DIGITS) {
            return if parts.negative { format!("-{exact}") } else { exact };
        }
    }
    approximate(&parts, significant)
}

/// `n / d` with exactly `places` digits after the point, a tie away from
/// zero, marked `≈` unless that is the number exactly.
pub fn show_fixed(n: &BigInt, d: &BigInt, places: usize) -> String {
    if d.is_zero() {
        return show(n, d, SIGNIFICANT);
    }
    let (kept, exact) = round_ratio(&(n.abs() * pow10(places)), &d.abs());
    let sign = if n.is_negative() != d.is_negative() && !kept.is_zero() { "-" } else { "" };
    format!("{}{sign}{}", if exact { "" } else { "≈" }, spell(&kept, places))
}

/// An exact irrational, known by its first digits, at `places` digits after the point.
pub fn show_fixed_approximation(number: &Approximation, places: usize) -> String {
    let count = number.exponent.map_or(0, |e| e + 1 + places as i64);
    let kept = if count < 0 { BigInt::zero() } else { round_digits(&number.digits, count as usize) };
    let sign = if number.negative && !kept.is_zero() { "-" } else { "" };
    format!("≈{sign}{}", spell(&kept, places))
}

/// `text`, a number as written above, with a comma between every three digits
/// before the point; the points over zero and an exponent are left as they are.
pub fn group_digits(text: &str) -> String {
    let start = text.find(|c: char| c.is_ascii_digit()).unwrap_or(text.len());
    let (sign, rest) = text.split_at(start);
    if text.ends_with("/0") || !matches!(sign, "" | "≈" | "-" | "≈-") {
        return text.to_string();
    }
    let end = rest.find(|c: char| !c.is_ascii_digit()).unwrap_or(rest.len());
    let (whole, rest) = rest.split_at(end);
    let mut out = sign.to_string();
    for (at, digit) in whole.chars().enumerate() {
        if at > 0 && (whole.len() - at).is_multiple_of(3) {
            out.push(',');
        }
        out.push(digit);
    }
    out + rest
}

#[cfg(test)]
#[path = "decimal_tests.rs"]
mod tests;
