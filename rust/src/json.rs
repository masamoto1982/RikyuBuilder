//! JSON typed into a shape (SPECIFICATION.md): text that is one JSON object
//! or array is that value. A number is the exact rational it spells, and a
//! member that is `null` is left out. Text is UTF-16, as JavaScript holds it,
//! so a lone surrogate stays what it was.

use crate::rational::{scaled, MAX_SCALE};
use std::collections::HashSet;
use std::fmt::Write;

/// The deepest a JSON value typed into a shape may nest.
const MAX_DEPTH: usize = 256;

pub enum Json {
    Nil,
    Bool(bool),
    /// In lowest terms.
    Num(String, String),
    Str(Vec<u16>),
    List(Vec<Json>),
    Record(Vec<(Vec<u16>, Json)>),
}

fn unit(text: &[u16], at: usize) -> Option<u8> {
    text.get(at).and_then(|&unit| u8::try_from(unit).ok())
}

fn digits_end(text: &[u16], mut at: usize) -> usize {
    while unit(text, at).is_some_and(|c| c.is_ascii_digit()) {
        at += 1;
    }
    at
}

/// Where the parts of a number end: its whole part, its fraction and all of it.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Numeral {
    pub whole: usize,
    pub part: usize,
    pub end: usize,
}

/// The longest JSON number at the start of `text`.
pub fn scan_number(text: &[u16]) -> Option<Numeral> {
    let start = usize::from(unit(text, 0) == Some(b'-'));
    let whole = if unit(text, start) == Some(b'0') { start + 1 } else { digits_end(text, start) };
    if whole == start {
        return None;
    }
    let mut part = whole;
    if unit(text, whole) == Some(b'.') {
        let end = digits_end(text, whole + 1);
        if end > whole + 1 {
            part = end;
        }
    }
    let mut end = part;
    if matches!(unit(text, part), Some(b'e' | b'E')) {
        let from = part + 1 + usize::from(matches!(unit(text, part + 1), Some(b'+' | b'-')));
        let last = digits_end(text, from);
        if last > from {
            end = last;
        }
    }
    Some(Numeral { whole, part, end })
}

struct Reader<'a> {
    text: &'a [u16],
    at: usize,
}

impl Reader<'_> {
    fn peek(&self) -> Option<u8> {
        unit(self.text, self.at)
    }

    fn space(&mut self) {
        while matches!(self.peek(), Some(b' ' | b'\t' | b'\n' | b'\r')) {
            self.at += 1;
        }
    }

    fn take(&mut self, c: u8) -> bool {
        let there = self.peek() == Some(c);
        self.at += usize::from(there);
        there
    }

    fn word(&mut self, word: &str) -> bool {
        let there = word.bytes().enumerate().all(|(i, c)| unit(self.text, self.at + i) == Some(c));
        self.at += if there { word.len() } else { 0 };
        there
    }

    fn string(&mut self) -> Option<Vec<u16>> {
        if !self.take(b'"') {
            return None;
        }
        let mut out = Vec::new();
        loop {
            let c = *self.text.get(self.at).filter(|&&c| c >= 0x20)?;
            self.at += 1;
            if c == u16::from(b'"') {
                return Some(out);
            }
            out.push(if c == u16::from(b'\\') { self.escape()? } else { c });
        }
    }

    fn escape(&mut self) -> Option<u16> {
        let c = self.peek()?;
        self.at += 1;
        Some(u16::from(match c {
            b'"' | b'\\' | b'/' => c,
            b'b' => 8,
            b'f' => 12,
            b'n' => b'\n',
            b'r' => b'\r',
            b't' => b'\t',
            b'u' => {
                let mut code = 0u16;
                for _ in 0..4 {
                    code = code << 4 | char::from(self.peek()?).to_digit(16)? as u16;
                    self.at += 1;
                }
                return Some(code);
            }
            _ => return None,
        }))
    }

    fn number(&mut self) -> Option<Json> {
        let text = &self.text[self.at..];
        let Numeral { whole, part, end } = scan_number(text)?;
        self.at += end;
        // All ASCII, as scanned.
        let ascii = |from: usize, to: usize| text[from..to].iter().map(|&c| char::from(c as u8)).collect::<String>();
        let negative = unit(text, 0) == Some(b'-');
        let fraction = ascii((whole + 1).min(part), part);
        let digits = ascii(usize::from(negative), whole) + &fraction;
        let power = if end > part { crate::rational::exponent(&ascii(part + 1, end)) } else { 0 };
        let power = power - fraction.len() as i64;
        if power.abs() > MAX_SCALE {
            return None;
        }
        let (n, d) = scaled(negative, &digits, power)?;
        Some(Json::Num(n.to_string(), d.to_string()))
    }

    fn value(&mut self, depth: usize) -> Option<Json> {
        if depth > MAX_DEPTH {
            return None;
        }
        self.space();
        match self.peek()? {
            b'{' => self.object(depth),
            b'[' => self.array(depth),
            b'"' => self.string().map(Json::Str),
            b't' => self.word("true").then_some(Json::Bool(true)),
            b'f' => self.word("false").then_some(Json::Bool(false)),
            b'n' => self.word("null").then_some(Json::Nil),
            _ => self.number(),
        }
    }

    fn array(&mut self, depth: usize) -> Option<Json> {
        self.at += 1;
        let mut items = Vec::new();
        self.space();
        if self.take(b']') {
            return Some(Json::List(items));
        }
        loop {
            items.push(self.value(depth + 1)?);
            self.space();
            if !self.take(b',') {
                return self.take(b']').then_some(Json::List(items));
            }
        }
    }

    fn object(&mut self, depth: usize) -> Option<Json> {
        self.at += 1;
        let mut entries = Vec::new();
        let mut seen = HashSet::new();
        self.space();
        if self.take(b'}') {
            return Some(Json::Record(entries));
        }
        loop {
            self.space();
            let key = self.string()?;
            // A name given twice says two things.
            if !seen.insert(key.clone()) {
                return None;
            }
            self.space();
            if !self.take(b':') {
                return None;
            }
            match self.value(depth + 1)? {
                Json::Nil => {}
                member => entries.push((key, member)),
            }
            self.space();
            if !self.take(b',') {
                return self.take(b'}').then_some(Json::Record(entries));
            }
        }
    }
}

/// The value `text` names when it is one JSON object or array, no space
/// around it; None for anything else.
pub fn read(text: &[u16]) -> Option<Json> {
    if !matches!(unit(text, 0), Some(b'{' | b'[')) {
        return None;
    }
    let mut reader = Reader { text, at: 0 };
    let value = reader.value(0)?;
    (reader.at == text.len()).then_some(value)
}

fn write_string(text: &[u16], out: &mut String) {
    out.push_str(r#"{"t":"str","v":""#);
    for &c in text {
        match u8::try_from(c) {
            Ok(c @ (b'"' | b'\\')) => out.extend(['\\', char::from(c)]),
            Ok(c @ 0x20..=0x7e) => out.push(char::from(c)),
            _ => _ = write!(out, "\\u{c:04x}"),
        }
    }
    out.push_str("\"}");
}

/// `value` as the JSON of a `GuestValue` (guest-language.ts), all ASCII.
pub fn write_guest(value: &Json, out: &mut String) {
    match value {
        Json::Nil => out.push_str(r#"{"t":"nil"}"#),
        Json::Bool(v) => _ = write!(out, r#"{{"t":"bool","v":{v}}}"#),
        Json::Num(n, d) => _ = write!(out, r#"{{"t":"num","n":"{n}","d":"{d}"}}"#),
        Json::Str(v) => write_string(v, out),
        Json::List(items) => {
            out.push_str(r#"{"t":"list","items":["#);
            for (at, item) in items.iter().enumerate() {
                out.push_str(if at > 0 { "," } else { "" });
                write_guest(item, out);
            }
            out.push_str("]}");
        }
        Json::Record(entries) => {
            out.push_str(r#"{"t":"record","entries":["#);
            for (at, (key, member)) in entries.iter().enumerate() {
                out.push_str(if at > 0 { ",[" } else { "[" });
                write_string(key, out);
                out.push(',');
                write_guest(member, out);
                out.push(']');
            }
            out.push_str("]}");
        }
    }
}

#[cfg(kani)]
#[path = "json_proofs.rs"]
mod proofs;
