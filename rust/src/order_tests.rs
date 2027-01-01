//! RB-VER-001-F — the order shapes are worked out in, on every graph of four.

use super::*;

/// Every graph of references among up to 4 shapes: an order holds each shape
/// that does not come to itself, once, after every shape it reads.
#[test]
fn every_graph_of_four_shapes() {
    for count in 1..=4usize {
        for graph in 0u32..1 << (count * count) {
            let reads = |reader: usize, source: usize| graph >> (reader * count + source) & 1 == 1;
            let pairs: Vec<(u32, u32)> =
                (0..count * count).filter(|&bit| graph >> bit & 1 == 1).map(|bit| ((bit / count) as u32, (bit % count) as u32)).collect();
            let order = work_order(count, &pairs);
            // Stuck: some walk along references is still going after `count` steps.
            let mut walking: Vec<bool> = vec![true; count];
            for _ in 0..count {
                walking = (0..count).map(|reader| (0..count).any(|source| reads(reader, source) && walking[source])).collect();
            }
            for (shape, &stuck) in walking.iter().enumerate() {
                let places: Vec<usize> = (0..order.len()).filter(|&at| order[at] as usize == shape).collect();
                assert_eq!(places.len(), usize::from(!stuck), "graph {graph:b} of {count}");
                for source in (0..count).filter(|&source| !stuck && reads(shape, source)) {
                    assert!(order[..places[0]].contains(&(source as u32)), "graph {graph:b} of {count}");
                }
            }
        }
    }
}
