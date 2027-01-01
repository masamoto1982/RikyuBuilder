//! RB-VER-008-K — shapes over and inside one another, for Kani: every four
//! shapes, chosen and touching in every way, and every nesting of three.
//! (`stack_tests.rs` runs every nesting of five.)

use super::*;

const SHAPES: usize = 4;

/// Bring forward and its kin: nothing is lost, and neither the chosen nor the
/// others change their order among themselves.
fn the_two_lots_keep_their_order(how: Restack) {
    let chosen: [bool; SHAPES] = kani::any();
    let over: [[bool; SHAPES]; SHAPES] = kani::any();
    let order = restack(&chosen, how, |a, b| over[a.min(b)][a.max(b)]);
    assert!(order.len() == SHAPES);
    let mut met = [false; SHAPES];
    for at in 0..SHAPES {
        let shape = order[at] as usize;
        assert!(!met[shape]);
        met[shape] = true;
        for &later in &order[at + 1..] {
            let later = later as usize;
            assert!(chosen[shape] != chosen[later] || shape < later);
            match how {
                Restack::Front => assert!(!(chosen[shape] && !chosen[later])),
                Restack::Back => assert!(!(!chosen[shape] && chosen[later])),
                // No chosen shape goes the wrong way.
                Restack::Forward => assert!(!(chosen[shape] && !chosen[later] && later < shape)),
                Restack::Backward => assert!(!(!chosen[shape] && chosen[later] && later < shape)),
            }
        }
    }
}

#[kani::proof]
#[kani::unwind(6)]
fn bring_forward() {
    the_two_lots_keep_their_order(Restack::Forward);
}

#[kani::proof]
#[kani::unwind(6)]
fn send_backward() {
    the_two_lots_keep_their_order(Restack::Backward);
}

#[kani::proof]
#[kani::unwind(6)]
fn bring_to_front() {
    the_two_lots_keep_their_order(Restack::Front);
}

#[kani::proof]
#[kani::unwind(6)]
fn send_to_back() {
    the_two_lots_keep_their_order(Restack::Back);
}

/// Whatever shapes are said to be inside, each is drawn once, after the shape
/// it is inside, and a nesting without a loop is left as it is.
#[kani::proof]
#[kani::unwind(8)]
fn every_nesting_is_drawn_from_the_outside_in() {
    let given: [i32; 3] = kani::any();
    kani::assume(given.iter().all(|&parent| (NO_PARENT..3).contains(&parent)));
    let mut parents = given;
    break_loops(&mut parents);
    let ends = |shape: usize| {
        let mut at = given[shape];
        for _ in 0..3 {
            at = if at == NO_PARENT { NO_PARENT } else { given[at as usize] };
        }
        at == NO_PARENT
    };
    for shape in 0..3 {
        assert!(parents[shape] == given[shape] || parents[shape] == NO_PARENT && !ends(shape));
    }
    let order = tree_order(&parents);
    assert!(order.len() == 3);
    let mut met = [false; 3];
    for &shape in &order {
        let shape = shape as usize;
        assert!(!met[shape]);
        met[shape] = true;
        assert!(parents[shape] == NO_PARENT || met[parents[shape] as usize]);
    }
}
