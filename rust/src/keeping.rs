//! Keeping projects in files: which of the two copies to read, in which order
//! to write them, and whether what was read may be opened and saved over. The
//! rule throughout is that what cannot be read is never written over, and that
//! one whole copy is there at every moment, however a write ends.

/// What is at the place of a copy.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Found {
    /// No file, or an empty one: nothing to lose.
    Nothing,
    Whole,
    /// Something that cannot be read, such as a file cut short.
    Damaged,
    /// Kept by a newer app, which may hold what this one would drop.
    Newer,
}

/// The newest form of the projects' file, of a workbook file and of a workbook that is read.
pub const NEWEST: f64 = 2.0;

/// What a file holds: whether it is empty, whether the projects in it can be
/// read, and the version it names, if any (one kept before versions names none).
pub fn found(empty: bool, readable: bool, version: Option<f64>) -> Found {
    match version {
        _ if empty => Found::Nothing,
        Some(version) if version > NEWEST => Found::Newer,
        _ if readable => Found::Whole,
        _ => Found::Damaged,
    }
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Side {
    Main,
    Spare,
}

/// Where the projects are read from, or why they are neither read nor written.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Source {
    /// Nothing was ever kept.
    Fresh,
    Kept(Side),
    Damaged,
    Newer,
}

/// The main copy if it is whole, else the spare. A damaged spare with no main
/// copy is a first save cut off, as the spare is written first: nothing was
/// kept yet.
pub fn source(main: Found, spare: Found) -> Source {
    match (main, spare) {
        (Found::Newer, _) | (_, Found::Newer) => Source::Newer,
        (Found::Whole, _) => Source::Kept(Side::Main),
        (_, Found::Whole) => Source::Kept(Side::Spare),
        (Found::Nothing, _) => Source::Fresh,
        (Found::Damaged, _) => Source::Damaged,
    }
}

/// The order to write both copies in, or None when neither may be written:
/// the copy that is read is written last, once the other one is whole.
pub fn write_order(source: Source) -> Option<[Side; 2]> {
    match source {
        Source::Fresh | Source::Kept(Side::Main) => Some([Side::Spare, Side::Main]),
        Source::Kept(Side::Spare) => Some([Side::Main, Side::Spare]),
        Source::Damaged | Source::Newer => None,
    }
}

/// Whether a workbook may be opened, and so later saved over.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Verdict {
    Open,
    Newer,
    /// No sheet of it can be read: shown, it would be blank.
    Empty,
}

/// `format` is the workbook's own, if it names one; `sheets`, how many of its sheets can be read.
pub fn verdict(format: Option<f64>, sheets: u32) -> Verdict {
    match format {
        Some(format) if format > NEWEST => Verdict::Newer,
        _ if sheets == 0 => Verdict::Empty,
        _ => Verdict::Open,
    }
}

#[cfg(kani)]
#[path = "keeping_proofs.rs"]
mod proofs;
