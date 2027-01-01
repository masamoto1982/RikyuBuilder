//! Whole-number arithmetic the numbers of a workbook rest on: exact
//! fractions, rounding, and the exact value of a binary float.

use num_bigint::BigInt;
use num_integer::Integer;
use num_traits::{Num, One, Pow, Signed, Zero};

/// `n / d` rounded to the nearest whole number, a tie away from zero, for
/// `n` not negative and `d` positive; and whether that is `n / d` exactly.
pub fn round_ratio<I: Integer + Clone>(n: &I, d: &I) -> (I, bool) {
    let (whole, rest) = n.div_mod_floor(d);
    let exact = rest.is_zero();
    // `rest ≥ d - rest`, rather than `2·rest ≥ d`, needs no wider word.
    let up = rest.clone() >= d.clone() - rest;
    (if up { whole + I::one() } else { whole }, exact)
}

/// A fraction in lowest terms over a positive denominator (`d` not 0).
pub fn reduced<I: Integer + Signed + Clone>(n: I, d: I) -> (I, I) {
    let divisor = n.gcd(&d);
    let divisor = if d.is_negative() { -divisor } else { divisor };
    (n / divisor.clone(), d / divisor)
}

/// A finite float taken apart: `±mantissa · 2^exponent`, the mantissa odd
/// whenever the exponent is negative, and zero as `0 · 2^0`.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct FloatParts {
    pub negative: bool,
    pub mantissa: u64,
    pub exponent: i32,
}

/// The parts of the float whose bits are `bits`; None for an infinity or NaN.
pub fn float_parts(bits: u64) -> Option<FloatParts> {
    let negative = bits >> 63 == 1;
    let biased = ((bits >> 52) & 0x7ff) as i32;
    let fraction = bits & ((1 << 52) - 1);
    if biased == 0x7ff {
        return None;
    }
    let (mantissa, exponent) = if biased == 0 { (fraction, -1074) } else { (fraction | 1 << 52, biased - 1075) };
    if mantissa == 0 {
        return Some(FloatParts { negative: false, mantissa: 0, exponent: 0 });
    }
    // In lowest terms: the denominator is a power of two.
    let shift = if exponent < 0 { mantissa.trailing_zeros().min(-exponent as u32) } else { 0 };
    Some(FloatParts { negative, mantissa: mantissa >> shift, exponent: exponent + shift as i32 })
}

pub fn pow10(k: usize) -> BigInt {
    Pow::pow(BigInt::from(10u8), k)
}

/// The exact rational a float is; NaN is `0/0` and either infinity `1/0`.
pub fn rational_of_float(v: f64) -> (BigInt, BigInt) {
    match float_parts(v.to_bits()) {
        None => (if v.is_nan() { BigInt::zero() } else { BigInt::one() }, BigInt::zero()),
        Some(FloatParts { negative, mantissa, exponent }) => {
            let n = BigInt::from(mantissa);
            let n = if negative { -n } else { n };
            if exponent >= 0 {
                (n << exponent as usize, BigInt::one())
            } else {
                (n, BigInt::one() << (-exponent) as usize)
            }
        }
    }
}

/// `n` as written in decimal, with a sign or without; None for anything else.
pub fn whole(text: &str) -> Option<BigInt> {
    BigInt::from_str_radix(text, 10).ok()
}

/// The number whose digits are `digits`, times `10^exponent`, in lowest terms.
pub fn scaled(negative: bool, digits: &str, exponent: i64) -> Option<(BigInt, BigInt)> {
    let n = whole(digits)?;
    let n = if negative { -n } else { n };
    let by = pow10(usize::try_from(exponent.unsigned_abs()).ok()?);
    Some(if exponent >= 0 { (n * by, BigInt::one()) } else { reduced(n, by) })
}

/// The largest power of ten a number typed in may be scaled by.
pub const MAX_SCALE: i64 = 4096;

/// `text`, digits with a sign or none, as an exponent; one past any `i64` answers the furthest there is.
pub fn exponent(text: &str) -> i64 {
    let digits = text.trim_start_matches(['+', '-']);
    let size = digits.parse::<i64>().unwrap_or(i64::MAX / 4);
    if text.starts_with('-') {
        -size
    } else {
        size
    }
}

/// A decimal numeral (`518.4`, `1e+21`, `-2.5e-7`) as the rational it names,
/// not reduced past its power of ten; None when it is no numeral.
pub fn rational_of_decimal(text: &str) -> Option<(BigInt, BigInt)> {
    let (negative, digits, places) = numeral(text)?;
    scaled(negative, &digits, places)
}

/// A numeral's sign, its digits without the point, and the power of ten they stand at.
pub fn numeral(text: &str) -> Option<(bool, String, i64)> {
    let (negative, rest) = text.strip_prefix('-').map_or((false, text), |rest| (true, rest));
    let (mantissa, power) = rest.split_once(['e', 'E']).unwrap_or((rest, "0"));
    let (whole, part) = mantissa.split_once('.').unwrap_or((mantissa, ""));
    let digits = format!("{whole}{part}");
    if digits.is_empty() || !digits.bytes().all(|b| b.is_ascii_digit()) {
        return None;
    }
    Some((negative, digits, exponent(power) - part.len() as i64))
}

/// A number typed into a table's square (`-1,234.50`, `1e3`, `.5`), as the exact number it spells.
pub fn typed_number(text: &str) -> Option<(BigInt, BigInt)> {
    let negative = text.starts_with('-');
    let rest = text.strip_prefix(['+', '-']).unwrap_or(text);
    let (mantissa, power) = match rest.split_once(['e', 'E']) {
        Some((mantissa, power)) => {
            let digits = power.strip_prefix(['+', '-']).unwrap_or(power);
            if !is_digits(digits) {
                return None;
            }
            (mantissa, power)
        }
        None => (rest, "0"),
    };
    let (whole, part) = match mantissa.split_once('.') {
        Some((_, "")) => return None,
        Some((whole, part)) => (whole, part),
        None => (mantissa, ""),
    };
    if !part.is_empty() && !is_digits(part) || whole.is_empty() && part.is_empty() {
        return None;
    }
    let whole = if whole.contains(',') { ungrouped(whole)? } else { whole.to_string() };
    if !whole.is_empty() && !is_digits(&whole) {
        return None;
    }
    let power = exponent(power).checked_sub(part.len() as i64)?;
    if power.abs() > MAX_SCALE {
        return None;
    }
    scaled(negative, &format!("{whole}{part}"), power)
}

fn is_digits(text: &str) -> bool {
    !text.is_empty() && text.bytes().all(|b| b.is_ascii_digit())
}

/// `1,234,567` without its commas; None when they do not stand between every three digits.
fn ungrouped(text: &str) -> Option<String> {
    let mut groups = text.split(',');
    let first = groups.next()?;
    let right = is_digits(first) && first.len() <= 3 && groups.all(|group| is_digits(group) && group.len() == 3);
    right.then(|| text.replace(',', ""))
}

#[cfg(kani)]
#[path = "rational_proofs.rs"]
mod proofs;
