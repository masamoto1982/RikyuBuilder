//! Undo and redo as positions alone: how many states are kept, and which of
//! them the workbook stands at. The states themselves (each a whole workbook)
//! stay where they are; this says which to drop and which to show.

/// `len` states are kept, oldest first, and the workbook stands at the one
/// `at`; with none kept, `len` is 0 and `at` means nothing.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Place {
    pub len: u32,
    pub at: u32,
}

/// What recording a new state does: keep the first `keep`, add the new one,
/// then drop the `drop` oldest.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Recorded {
    pub keep: u32,
    pub drop: u32,
    pub place: Place,
}

impl Place {
    /// A new state after the one the workbook stands at: those ahead of it
    /// are dropped, and the oldest one past `limit` states.
    pub fn record(self, limit: u32) -> Recorded {
        let keep = if self.len == 0 { 0 } else { self.at + 1 };
        let drop = u32::from(keep >= limit.max(1));
        let len = keep - drop + 1;
        Recorded { keep, drop, place: Place { len, at: len - 1 } }
    }

    pub fn can_undo(self) -> bool {
        self.len > 0 && self.at > 0
    }

    pub fn can_redo(self) -> bool {
        self.len > 0 && self.at < self.len - 1
    }

    /// The place one state back, or None when this is the oldest.
    pub fn undo(self) -> Option<Place> {
        self.can_undo().then(|| Place { at: self.at - 1, ..self })
    }

    /// The place one state on, or None when this is the newest.
    pub fn redo(self) -> Option<Place> {
        self.can_redo().then(|| Place { at: self.at + 1, ..self })
    }
}

#[cfg(kani)]
#[path = "history_proofs.rs"]
mod proofs;
