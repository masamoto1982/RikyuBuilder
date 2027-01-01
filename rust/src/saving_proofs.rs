//! RB-VER-003-K — the saver, for Kani: from any state it can be in, with one
//! save under way or several, no change is taken for kept that is not, and
//! none is forgotten.

use super::*;

/// The saver, whether its newest save is under way, an older one under way
/// (0 for none), and what the store really holds.
#[derive(Clone, Copy)]
struct World {
    saving: Saving,
    newest: bool,
    older: u32,
    held: u32,
}

impl World {
    /// The invariant: true of a saver just made, and kept by every step below.
    fn holds(self) -> bool {
        let Saving { changed, begun, kept } = self.saving;
        kept == self.held
            && kept <= begun
            && begun <= changed
            // A change not kept has a save under way, or one can be begun for it.
            && (begun == kept || self.newest)
            && (!self.newest || begun > 0)
            && self.older <= changed
            && (self.older == 0 || !self.newest || self.older <= begun)
    }
}

fn any_world() -> World {
    let saving = Saving { changed: kani::any(), begun: kani::any(), kept: kani::any() };
    let world = World { saving, newest: kani::any(), older: kani::any(), held: kani::any() };
    kani::assume(world.holds() && saving.changed < u32::MAX);
    world
}

#[kani::proof]
fn a_saver_just_made_has_nothing_to_save() {
    let saving = Saving { changed: 0, begun: 0, kept: 0 };
    assert!(World { saving, newest: false, older: 0, held: 0 }.holds());
    assert!(saving.settled() && saving.begin().is_none());
}

#[kani::proof]
fn no_change_is_taken_for_kept_that_is_not() {
    let mut world = any_world();
    match kani::any::<u8>() {
        0 => {
            world.saving = world.saving.change();
            assert!(!world.saving.settled());
        }
        1 => {
            // The save under way, if any, becomes the older one (one older at a time).
            kani::assume(world.older == 0 || !world.newest);
            if let Some(begun) = world.saving.begin() {
                if world.newest {
                    world.older = world.saving.begun;
                }
                world.saving = begun;
                world.newest = true;
            }
        }
        2 => {
            // The store writes in the order it was asked: the older save ends first.
            kani::assume(world.newest && world.older == 0);
            let ok = kani::any();
            let save = world.saving.begun;
            world.saving = world.saving.end(save, ok);
            world.newest = false;
            if ok {
                world.held = world.held.max(save);
            }
        }
        _ => {
            kani::assume(world.older != 0 && world.newest && world.older < world.saving.begun);
            let ok = kani::any();
            world.saving = world.saving.end(world.older, ok);
            if ok {
                world.held = world.held.max(world.older);
            }
            world.older = 0;
        }
    }
    assert!(world.holds());
    assert_eq!(world.saving.settled(), world.held == world.saving.changed);
    // Nothing is forgotten: whatever is not kept is being saved, or can be.
    assert!(world.saving.settled() || world.newest || world.saving.begin().is_some());
}

#[kani::proof]
fn a_failed_save_is_always_tried_again_within_a_minute() {
    let failures: u32 = kani::any();
    let delay = retry_delay(failures);
    assert!((1000..=60_000).contains(&delay));
    assert!(failures == u32::MAX || retry_delay(failures + 1) >= delay);
}
