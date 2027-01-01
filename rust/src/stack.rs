//! Shapes over and inside one another: the order they are drawn in, back to
//! front, as positions in the list they came in.

/// Whether a shape is inside no other, in a list of parents.
pub const NO_PARENT: i32 = -1;

/// Breaks every loop of shapes each inside the next where it is first met,
/// so that each shape has a way out; `parents[i]` is what shape `i` is inside.
pub fn break_loops(parents: &mut [i32]) {
    for shape in 0..parents.len() {
        // A walk with no end in as many steps as there are shapes goes round.
        let mut at = parents[shape];
        let mut steps = 0;
        while at != NO_PARENT && steps < parents.len() {
            at = parents[at as usize];
            steps += 1;
        }
        if at != NO_PARENT {
            parents[shape] = NO_PARENT;
        }
    }
}

/// The order that draws each shape right after the one it is inside and that
/// one's earlier children, otherwise as they came. `parents` has no loop.
pub fn tree_order(parents: &[i32]) -> Vec<u32> {
    let mut order = Vec::with_capacity(parents.len());
    // Each shape's first child and next sibling, in the order they came.
    let mut first = vec![NO_PARENT; parents.len()];
    let mut sibling = vec![NO_PARENT; parents.len()];
    let mut root = NO_PARENT;
    for shape in (0..parents.len()).rev() {
        let list = match parents[shape] {
            NO_PARENT => &mut root,
            parent => &mut first[parent as usize],
        };
        sibling[shape] = *list;
        *list = shape as i32;
    }
    let mut at = root;
    while at != NO_PARENT {
        order.push(at as u32);
        let shape = at as usize;
        at = first[shape];
        // No child: on to the nearest shape above with a sibling left.
        let mut up = shape as i32;
        while at == NO_PARENT && up != NO_PARENT {
            at = sibling[up as usize];
            up = parents[up as usize];
        }
    }
    order
}

/// Which way a restacking moves the chosen shapes: past the next shape over
/// or under them, or to the very front or back.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Restack {
    Forward,
    Backward,
    Front,
    Back,
}

/// Puts the chosen of `order[from..=to]` after the others there, or before
/// them, each lot keeping its own order.
fn part(order: &mut [u32], from: usize, to: usize, chosen: &[bool], chosen_last: bool) {
    // An insertion sort by which lot each is in: stable, and in place.
    for end in from + 1..=to {
        let mut at = end;
        while at > from && chosen[order[at] as usize] != chosen_last && chosen[order[at - 1] as usize] == chosen_last {
            order.swap(at, at - 1);
            at -= 1;
        }
    }
}

/// The order of shapes 0, 1, … (back to front) after moving the chosen ones.
/// Forward and backward take each past the nearest shape not chosen that
/// `touches` it on that side, the chosen on the way going along, so that the
/// chosen keep their order among themselves.
pub fn restack(chosen: &[bool], how: Restack, touches: impl Fn(usize, usize) -> bool) -> Vec<u32> {
    let count = chosen.len();
    let mut order: Vec<u32> = (0..count as u32).collect();
    if count == 0 {
        return order;
    }
    match how {
        Restack::Front => part(&mut order, 0, count - 1, chosen, true),
        Restack::Back => part(&mut order, 0, count - 1, chosen, false),
        // The frontmost chosen first, so one never has to pass another.
        Restack::Forward => {
            for shape in (0..count).rev() {
                if !chosen[shape] {
                    continue;
                }
                let Some(at) = order.iter().position(|&each| each as usize == shape) else { continue };
                let passes = |&place: &usize| !chosen[order[place] as usize] && touches(shape, order[place] as usize);
                if let Some(past) = (at + 1..count).find(passes) {
                    part(&mut order, at, past, chosen, true);
                }
            }
        }
        Restack::Backward => {
            for shape in 0..count {
                if !chosen[shape] {
                    continue;
                }
                let Some(at) = order.iter().position(|&each| each as usize == shape) else { continue };
                let passes = |&place: &usize| !chosen[order[place] as usize] && touches(shape, order[place] as usize);
                if let Some(past) = (0..at).rev().find(passes) {
                    part(&mut order, past, at, chosen, false);
                }
            }
        }
    }
    order
}

#[cfg(test)]
#[path = "stack_tests.rs"]
mod tests;

#[cfg(kani)]
#[path = "stack_proofs.rs"]
mod proofs;
