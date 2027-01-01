//! A slider's or a knob's range: which values it can stand at, exactly.

use crate::rational::{numeral, reduced, scaled};
use num_bigint::BigInt;
use num_integer::Integer;
use num_traits::Signed;

/// The most steps a range may hold: more could not be told apart by a drag.
pub const MAX_STEPS: u32 = 1_000_000;

/// Why a range has no values.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum NoRange {
    /// The step is 0 or less.
    Step,
    /// The greatest value is less than the least.
    Backwards,
    /// It holds more than `MAX_STEPS`.
    TooMany,
}

/// How many whole steps fit from `min` up to `max`, each a fraction over a
/// positive denominator.
pub fn steps_between<I: Integer + Signed + Clone + TryInto<u32>>(min: (&I, &I), max: (&I, &I), step: (&I, &I)) -> Result<u32, NoRange> {
    if !step.0.is_positive() {
        return Err(NoRange::Step);
    }
    let rise = max.0.clone() * min.1.clone() - min.0.clone() * max.1.clone();
    if rise.is_negative() {
        return Err(NoRange::Backwards);
    }
    // (max - min) / step, rounded down.
    let steps = rise * step.1.clone() / (min.1.clone() * max.1.clone() * step.0.clone());
    match steps.try_into() {
        Ok(steps) if steps <= MAX_STEPS => Ok(steps),
        _ => Err(NoRange::TooMany),
    }
}

/// `min + notch · step`, exactly, in lowest terms.
pub fn value_at<I: Integer + Signed + Clone>(min: (&I, &I), step: (&I, &I), notch: I) -> (I, I) {
    reduced(min.0.clone() * step.1.clone() + notch * step.0.clone() * min.1.clone(), min.1.clone() * step.1.clone())
}

/// `notch` kept within a range of `steps`: a whole number from 0 to it.
pub fn clamp_notch(steps: u32, notch: f64) -> u32 {
    if notch.is_nan() || notch.is_infinite() || notch < 0.5 {
        return 0;
    }
    if notch >= f64::from(steps) {
        return steps;
    }
    // Below `steps`, so it fits; a half goes up, as Math.round takes it.
    let whole = notch as u32;
    if notch - f64::from(whole) >= 0.5 {
        whole + 1
    } else {
        whole
    }
}

/// The most significant digits, and power of ten, of a float taken as the decimal it is written as.
const SHORT_DIGITS: usize = 12;
const SHORT_POWER: i64 = 15;

/// A float's shortest decimal as the fraction it spells, when it is a short
/// one (`0.7` is 7/10, not the binary fraction a hair above it).
pub fn short_decimal(text: &str) -> Option<(BigInt, BigInt)> {
    let (negative, digits, power) = numeral(text)?;
    if digits.trim_matches('0').len() > SHORT_DIGITS || power.abs() > SHORT_POWER {
        return None;
    }
    scaled(negative, &digits, power)
}

#[cfg(kani)]
#[path = "range_proofs.rs"]
mod proofs;
