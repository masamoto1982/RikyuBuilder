//! What JavaScript calls (src/rikyu-builder/core.ts). A number of any size
//! crosses as decimal text, a fraction as `n/d`, positions as arrays.

use crate::{calendar, decimal, history, json, keeping, order, range, rational, saving, stack, time_text};
use num_bigint::BigInt;
use wasm_bindgen::prelude::*;

fn whole(text: &str) -> Result<BigInt, JsError> {
    rational::whole(text).ok_or_else(|| JsError::new("not a whole number"))
}

fn fraction((n, d): (BigInt, BigInt)) -> String {
    format!("{n}/{d}")
}

// ---------------------------------------------------------- numbers

#[wasm_bindgen]
pub fn show_rational(n: &str, d: &str, significant: usize) -> Result<String, JsError> {
    Ok(decimal::show(&whole(n)?, &whole(d)?, significant))
}

#[wasm_bindgen]
pub fn show_fixed(n: &str, d: &str, places: usize) -> Result<String, JsError> {
    Ok(decimal::show_fixed(&whole(n)?, &whole(d)?, places))
}

fn approximation(negative: bool, exponent: Option<i32>, digits: String) -> decimal::Approximation {
    decimal::Approximation { negative, exponent: exponent.map(i64::from), digits }
}

#[wasm_bindgen]
pub fn show_approximation(negative: bool, exponent: Option<i32>, digits: String, significant: usize) -> String {
    decimal::approximate(&approximation(negative, exponent, digits), significant)
}

#[wasm_bindgen]
pub fn show_fixed_approximation(negative: bool, exponent: Option<i32>, digits: String, places: usize) -> String {
    decimal::show_fixed_approximation(&approximation(negative, exponent, digits), places)
}

/// `-` or nothing, the exponent or nothing, and the first digits, each after a comma.
#[wasm_bindgen]
pub fn leading_parts(n: &str, d: &str) -> Result<String, JsError> {
    let parts = decimal::parts_of(&whole(n)?, &whole(d)?);
    let sign = if parts.negative { "-" } else { "" };
    Ok(format!("{sign},{},{}", parts.exponent.map_or(String::new(), |e| e.to_string()), parts.digits))
}

#[wasm_bindgen]
pub fn group_digits(text: &str) -> String {
    decimal::group_digits(text)
}

#[wasm_bindgen]
pub fn rational_of_float(v: f64) -> String {
    fraction(rational::rational_of_float(v))
}

#[wasm_bindgen]
pub fn rational_of_decimal(text: &str) -> Option<String> {
    rational::rational_of_decimal(text).map(fraction)
}

#[wasm_bindgen]
pub fn typed_number(text: &str) -> Option<String> {
    rational::typed_number(text).map(fraction)
}

// ------------------------------------------------- dates, times, JSON

#[wasm_bindgen]
pub fn days_from_civil(year: f64, month: f64, day: f64) -> f64 {
    calendar::days_from_civil(year as i64, month as i64, day as i64) as f64
}

#[wasm_bindgen]
pub fn civil_from_days(days: f64) -> Vec<f64> {
    let (year, month, day) = calendar::civil_from_days(days as i64);
    vec![year as f64, month as f64, day as f64]
}

/// The kind of date or time typed, and its amount after a space.
#[wasm_bindgen]
pub fn read_time(text: &str) -> Option<String> {
    time_text::read_time(text).map(|(kind, n, d)| format!("{} {n}/{d}", kind.name()))
}

#[wasm_bindgen]
pub fn time_text(kind: &str, n: &str, d: &str) -> Result<Option<String>, JsError> {
    let kind = time_text::Kind::named(kind).ok_or_else(|| JsError::new("no such kind of time"))?;
    Ok(time_text::time_text(kind, &whole(n)?, &whole(d)?))
}

#[wasm_bindgen]
pub fn why_text(text: &str) -> Option<String> {
    time_text::why_text(text)
}

#[wasm_bindgen]
pub fn offset_seconds(text: &str) -> Option<i32> {
    time_text::offset_seconds(text).map(|seconds| seconds as i32)
}

/// The JSON of the `GuestValue` that `text` (UTF-16) names.
#[wasm_bindgen]
pub fn read_json(text: &[u16]) -> Option<String> {
    let value = json::read(text)?;
    let mut out = String::new();
    json::write_guest(&value, &mut out);
    Some(out)
}

// ----------------------------------------------------------- ranges

/// How many steps the range holds, or why it holds none: -1 its step, -2 its bounds, -3 too many.
#[wasm_bindgen]
pub fn range_steps(min_n: &str, min_d: &str, max_n: &str, max_d: &str, step_n: &str, step_d: &str) -> Result<i32, JsError> {
    let steps = range::steps_between((&whole(min_n)?, &whole(min_d)?), (&whole(max_n)?, &whole(max_d)?), (&whole(step_n)?, &whole(step_d)?));
    Ok(match steps {
        Ok(steps) => steps as i32,
        Err(range::NoRange::Step) => -1,
        Err(range::NoRange::Backwards) => -2,
        Err(range::NoRange::TooMany) => -3,
    })
}

#[wasm_bindgen]
pub fn range_value(min_n: &str, min_d: &str, step_n: &str, step_d: &str, notch: u32) -> Result<String, JsError> {
    Ok(fraction(range::value_at((&whole(min_n)?, &whole(min_d)?), (&whole(step_n)?, &whole(step_d)?), notch.into())))
}

#[wasm_bindgen]
pub fn clamp_notch(steps: u32, notch: f64) -> u32 {
    range::clamp_notch(steps, notch)
}

#[wasm_bindgen]
pub fn short_decimal(text: &str) -> Option<String> {
    range::short_decimal(text).map(fraction)
}

#[wasm_bindgen]
pub fn reduced(n: &str, d: &str) -> Result<String, JsError> {
    Ok(fraction(rational::reduced(whole(n)?, whole(d)?)))
}

// ---------------------------------------------------- order, history

/// `reads` holds each reference's reader and source, one pair after another.
#[wasm_bindgen]
pub fn work_order(count: usize, reads: &[u32]) -> Vec<u32> {
    let pairs: Vec<(u32, u32)> = reads.as_chunks::<2>().0.iter().map(|&[reader, source]| (reader, source)).collect();
    order::work_order(count, &pairs)
}

/// Breaks the loops among `parents` in place, and answers the drawing order.
#[wasm_bindgen]
pub fn tree_order(parents: &mut [i32]) -> Vec<u32> {
    stack::break_loops(parents);
    stack::tree_order(parents)
}

/// `boxes` holds each shape's left, top, right and bottom.
#[wasm_bindgen]
pub fn restack(boxes: &[f64], chosen: &[u8], how: &str) -> Result<Vec<u32>, JsError> {
    let how = match how {
        "forward" => stack::Restack::Forward,
        "backward" => stack::Restack::Backward,
        "front" => stack::Restack::Front,
        "back" => stack::Restack::Back,
        _ => return Err(JsError::new("no such restacking")),
    };
    let chosen: Vec<bool> = chosen.iter().map(|&each| each != 0).collect();
    let touches = |a: usize, b: usize| {
        let (a, b) = (&boxes[4 * a..4 * a + 4], &boxes[4 * b..4 * b + 4]);
        a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3]
    };
    Ok(stack::restack(&chosen, how, touches))
}

/// How many states to keep and how many of the oldest to drop, then the new length and place.
#[wasm_bindgen]
pub fn history_record(len: u32, at: u32, limit: u32) -> Vec<u32> {
    let history::Recorded { keep, drop, place } = history::Place { len, at }.record(limit);
    vec![keep, drop, place.len, place.at]
}

#[wasm_bindgen]
pub fn history_undo(len: u32, at: u32) -> Option<u32> {
    history::Place { len, at }.undo().map(|place| place.at)
}

#[wasm_bindgen]
pub fn history_redo(len: u32, at: u32) -> Option<u32> {
    history::Place { len, at }.redo().map(|place| place.at)
}

// ------------------------------------------------- keeping and saving

fn found(code: u8) -> keeping::Found {
    match code {
        0 => keeping::Found::Nothing,
        1 => keeping::Found::Whole,
        2 => keeping::Found::Damaged,
        _ => keeping::Found::Newer,
    }
}

/// What a file holds: 0 nothing, 1 whole, 2 damaged, 3 newer.
#[wasm_bindgen]
pub fn keeping_found(empty: bool, readable: bool, version: Option<f64>) -> u8 {
    keeping::found(empty, readable, version) as u8
}

/// The copies to read and write, 0 the main one and 1 the spare: nothing when
/// neither may be written; else the one to read (2 for none kept yet), then
/// the two in the order they are written.
#[wasm_bindgen]
pub fn keeping_plan(main: u8, spare: u8) -> Vec<u8> {
    let source = keeping::source(found(main), found(spare));
    let read = match source {
        keeping::Source::Kept(side) => side as u8,
        _ => 2,
    };
    keeping::write_order(source).map_or(Vec::new(), |order| vec![read, order[0] as u8, order[1] as u8])
}

/// Whether a workbook may be opened: 0 yes, 1 it is of a newer app, 2 no sheet of it can be read.
#[wasm_bindgen]
pub fn keeping_verdict(format: Option<f64>, sheets: u32) -> u8 {
    keeping::verdict(format, sheets) as u8
}

/// The saver of one workbook.
#[wasm_bindgen]
pub struct Saver(saving::Saving);

#[wasm_bindgen]
impl Saver {
    #[wasm_bindgen(constructor)]
    #[allow(clippy::new_without_default)]
    pub fn new() -> Saver {
        Saver(saving::Saving { changed: 0, begun: 0, kept: 0 })
    }

    pub fn change(&mut self) {
        self.0 = self.0.change();
    }

    /// The number of the save begun, to be given to `end`; nothing when none is to be.
    pub fn begin(&mut self) -> Option<u32> {
        self.0 = self.0.begin()?;
        Some(self.0.begun)
    }

    pub fn end(&mut self, save: u32, ok: bool) {
        self.0 = self.0.end(save, ok);
    }

    pub fn settled(&self) -> bool {
        self.0.settled()
    }
}

#[wasm_bindgen]
pub fn retry_delay(failures: u32) -> u32 {
    saving::retry_delay(failures)
}
