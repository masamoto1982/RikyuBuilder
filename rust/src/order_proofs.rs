//! RB-VER-001-K — the order shapes are worked out in, for Kani: every graph
//! of references among three shapes, themselves included.
//! (`order_tests.rs` runs every graph of four.)

use super::*;

const SHAPES: usize = 3;

/// Every set of `LEN` different references, by the bits of each reader's and source's place.
fn any_graph<const LEN: usize>() -> [(u32, u32); LEN] {
    let mut pairs = [(0, 0); LEN];
    let mut last = None;
    for pair in &mut pairs {
        let bit: u8 = kani::any();
        kani::assume((bit as usize) < SHAPES * SHAPES && last.is_none_or(|last| bit > last));
        last = Some(bit);
        *pair = (u32::from(bit) / SHAPES as u32, u32::from(bit) % SHAPES as u32);
    }
    pairs
}

fn an_order_puts_sources_first<const LEN: usize>() {
    let pairs = any_graph::<LEN>();
    let mut order = [0; SHAPES];
    let found = place_all(&pairs, &mut order, &mut [0; SHAPES], &mut [0; SHAPES + 1], &mut [0; LEN]);
    let order = &order[..found];
    // Each shape's place; a shape left out has none.
    let mut place = [usize::MAX; SHAPES];
    for (at, &shape) in order.iter().enumerate() {
        assert!(place[shape as usize] == usize::MAX);
        place[shape as usize] = at;
    }
    let mut stuck = [false; SHAPES];
    for &(reader, source) in &pairs {
        let (reader, source) = (reader as usize, source as usize);
        if place[reader] != usize::MAX {
            assert!(place[source] < place[reader]);
        }
        stuck[reader] |= place[source] == usize::MAX;
    }
    // A shape is left out only for reading one left out, which can only go round.
    for shape in 0..SHAPES {
        assert_eq!(place[shape] == usize::MAX, stuck[shape]);
    }
}

macro_rules! graphs {
    ($($name:ident $len:literal)*) => {$(
        #[kani::proof]
        #[kani::unwind(11)]
        fn $name() {
            an_order_puts_sources_first::<$len>();
        }
    )*};
}
graphs!(no_reference 0 one_reference 1 two_references 2 three_references 3 four_references 4 five_references 5 six_references 6 seven_references 7 eight_references 8 nine_references 9);
