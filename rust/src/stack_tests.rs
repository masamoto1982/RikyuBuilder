//! RB-VER-008-B — every nesting of five shapes.

use super::*;

/// Every list of parents of up to 5 shapes: each shape is drawn once, right
/// after its parent and that one's earlier children.
#[test]
fn every_tree_of_five_shapes() {
    for count in 0..=5usize {
        for code in 0..(count + 1).pow(count as u32) {
            let mut parents: Vec<i32> = (0..count).map(|at| (code / (count + 1).pow(at as u32) % (count + 1)) as i32 - 1).collect();
            let given = parents.clone();
            break_loops(&mut parents);
            let order = tree_order(&parents);
            fn visit(parents: &[i32], shape: i32, out: &mut Vec<u32>) {
                for child in 0..parents.len() {
                    if parents[child] == shape {
                        out.push(child as u32);
                        visit(parents, child as i32, out);
                    }
                }
            }
            let mut meant = Vec::new();
            visit(&parents, NO_PARENT, &mut meant);
            assert_eq!(order, meant, "{given:?}");
            assert_eq!(order.len(), count, "{given:?}");
            assert!((0..count).all(|at| parents[at] == given[at] || parents[at] == NO_PARENT));
        }
    }
}
