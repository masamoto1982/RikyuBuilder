//! Rikyu Builder's core: the rules whose failure would show a wrong value as
//! a right one, or lose what a person did, whatever language the formulas are
//! in and whatever draws the page. Nothing here knows of a formula language,
//! a browser or a file.
//!
//! Each rule is a function over plain data, small enough for Kani to decide
//! (`*_proofs.rs`, docs/quality/FORMAL_VERIFICATION.md). Where the app needs
//! numbers of any size, the function is generic over the integer: it is
//! proved on machine words and shipped on `BigInt`.

pub mod calendar;
pub mod decimal;
pub mod history;
pub mod json;
pub mod keeping;
pub mod order;
pub mod range;
pub mod rational;
pub mod saving;
pub mod stack;
pub mod time_text;

#[cfg(feature = "wasm")]
mod bindings;
