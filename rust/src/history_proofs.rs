//! RB-VER-006-K — undo and redo for every number of states and every limit a
//! `u32` holds, for Kani.

use super::*;

fn any_place() -> Place {
    let place = Place { len: kani::any(), at: kani::any() };
    // The one invariant, which `record` below is shown to keep.
    kani::assume(if place.len == 0 { place.at == 0 } else { place.at < place.len });
    place
}

#[kani::proof]
fn recording_keeps_what_is_behind_and_drops_only_the_oldest() {
    let (place, limit): (Place, u32) = (any_place(), kani::any());
    kani::assume(limit >= 1 && place.len < u32::MAX);
    let behind = if place.len == 0 { 0 } else { place.at + 1 };
    let Recorded { keep, drop, place: now } = place.record(limit);
    assert_eq!(keep, behind);
    assert_eq!(drop, u32::from(behind >= limit));
    assert_eq!(now.len, behind - drop + 1);
    assert_eq!(now.at, now.len - 1);
    // Within the limit, as long as the history was.
    assert!(place.len > limit || now.len <= limit);
    // The state just left is what undo gives back, unless only one is kept.
    assert_eq!(now.can_undo(), behind > drop);
    assert!(!now.can_redo());
}

#[kani::proof]
fn undo_and_redo_are_each_others_way_back() {
    let place = any_place();
    match place.undo() {
        Some(back) => assert!(back.len == place.len && back.at + 1 == place.at && back.redo() == Some(place)),
        None => assert!(place.at == 0),
    }
    match place.redo() {
        Some(on) => assert!(on.len == place.len && on.at < on.len && on.at == place.at + 1 && on.undo() == Some(place)),
        None => assert!(place.len == 0 || place.at == place.len - 1),
    }
    assert_eq!(place.undo().is_some(), place.can_undo());
    assert_eq!(place.redo().is_some(), place.can_redo());
}
