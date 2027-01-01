//! RB-VER-003-K — what is kept, for Kani: the two copies after any writes cut
//! off anywhere, the saver after any changes and saves (`saving_proofs.rs`),
//! and what may be opened.

use super::*;

/// What a place holds, with which save it is where it is whole.
#[derive(Clone, Copy)]
struct Place {
    found: Found,
    save: u32,
}

fn any_found() -> Found {
    match kani::any::<u8>() {
        0 => Found::Nothing,
        1 => Found::Whole,
        2 => Found::Damaged,
        _ => Found::Newer,
    }
}

fn read(main: Place, spare: Place) -> Option<u32> {
    match source(main.found, spare.found) {
        Source::Kept(Side::Main) => Some(main.save),
        Source::Kept(Side::Spare) => Some(spare.save),
        _ => None,
    }
}

/// One step of induction: from any two files, whatever happened to them
/// before, a save that ends anywhere leaves what was read or what was saved.
#[kani::proof]
fn a_save_cut_off_anywhere_leaves_the_old_projects_or_the_new() {
    let mut main = Place { found: any_found(), save: kani::any() };
    let mut spare = Place { found: any_found(), save: kani::any() };
    let (from, before, new) = (source(main.found, spare.found), read(main, spare), kani::any());
    let Some(order) = write_order(from) else {
        // Not written at all: refused only for what is there and cannot be read.
        assert!(before.is_none() && (main.found == Found::Damaged || main.found == Found::Newer || spare.found == Found::Newer));
        return;
    };
    // What cannot be read is written over only where the other copy is whole.
    assert!(before.is_some() || main.found == Found::Nothing);
    assert!(main.found != Found::Newer && spare.found != Found::Newer);
    // How many writes end; the one after them is cut off midway, if it was begun.
    let (ended, begun): (usize, bool) = (kani::any(), kani::any());
    kani::assume(ended <= 2);
    for (at, copy) in order.into_iter().enumerate() {
        let place = match copy {
            Side::Main => &mut main,
            Side::Spare => &mut spare,
        };
        if at < ended {
            *place = Place { found: Found::Whole, save: new };
        } else if at == ended && begun {
            place.found = if kani::any() { Found::Nothing } else { Found::Damaged };
        }
    }
    let after = read(main, spare);
    match before {
        Some(old) => assert!(after == Some(old) || after == Some(new)),
        // Nothing was kept: the save, or nothing still, and never a refusal.
        None => assert!(after == Some(new) || source(main.found, spare.found) == Source::Fresh),
    }
    if ended == 2 {
        assert_eq!(after, Some(new));
    }
}

#[kani::proof]
fn a_file_is_nothing_only_when_it_is_empty() {
    let (empty, readable, version): (bool, bool, Option<f64>) = (kani::any(), kani::any(), kani::any());
    let what = found(empty, readable, version);
    assert_eq!(what == Found::Nothing, empty);
    assert!(what != Found::Whole || (readable && !version.is_some_and(|version| version > NEWEST)));
    assert!(what != Found::Damaged || !readable);
}

#[kani::proof]
fn only_a_workbook_that_can_be_read_whole_is_opened() {
    let (format, sheets): (Option<f64>, u32) = (kani::any(), kani::any());
    let newer = format.is_some_and(|format| format > NEWEST);
    assert_eq!(verdict(format, sheets) == Verdict::Open, !newer && sheets > 0);
    assert_eq!(verdict(format, sheets) == Verdict::Newer, newer);
}
