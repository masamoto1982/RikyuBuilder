//! What the saver knows of the changes made to the workbook shown: each change
//! is counted, and a save keeps every change counted when it began. Saves end
//! in any order, and may fail.

/// The changes made, the last of them a save was begun for, and the last of
/// them that is kept.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Saving {
    pub changed: u32,
    pub begun: u32,
    pub kept: u32,
}

impl Saving {
    pub fn change(self) -> Saving {
        Saving { changed: self.changed + 1, ..self }
    }

    /// Begins a save of all changes made, or None when one is under way for
    /// them already or all are kept.
    pub fn begin(self) -> Option<Saving> {
        (self.begun < self.changed).then_some(Saving { begun: self.changed, ..self })
    }

    /// The save begun for the changes up to `save` ended. A failed one is to
    /// be begun again, unless a later save is under way.
    pub fn end(self, save: u32, ok: bool) -> Saving {
        if ok {
            let kept = self.kept.max(save);
            Saving { kept, begun: self.begun.max(kept), ..self }
        } else if save == self.begun {
            Saving { begun: self.kept, ..self }
        } else {
            self
        }
    }

    pub fn settled(self) -> bool {
        self.kept == self.changed
    }
}

/// How long, in milliseconds, before a save is tried again that failed
/// `failures` times in a row: twice as long each time, up to a minute.
pub fn retry_delay(failures: u32) -> u32 {
    (1000 << failures.clamp(1, 7)).min(60_000)
}

#[cfg(kani)]
#[path = "saving_proofs.rs"]
mod proofs;
