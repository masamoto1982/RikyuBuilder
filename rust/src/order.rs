//! The order a workbook's shapes are worked out in: each once every shape it
//! reads has been, and never one that reaches itself.

/// The order to work `count` shapes out in, given each reference as the shape
/// reading and the shape read (a pair no more than once). A shape left out
/// reaches itself, or reads one that does: a circular reference.
pub fn work_order(count: usize, reads: &[(u32, u32)]) -> Vec<u32> {
    let mut order = vec![0; count];
    let found = place_all(reads, &mut order, &mut vec![0; count], &mut vec![0; count + 1], &mut vec![0; reads.len()]);
    order.truncate(found);
    order
}

/// Writes the order into `order` and answers how many shapes it holds. The
/// rest is room to work in, all zero (lent, so that Kani has no heap to
/// follow): how many of its sources each shape still waits for, where each
/// shape's readers stand, and those readers.
fn place_all(reads: &[(u32, u32)], order: &mut [u32], waiting: &mut [u32], stands: &mut [u32], readers: &mut [u32]) -> usize {
    // First how many readers each shape has, then where they end, then, as
    // each is written before the last, where they start.
    for &(reader, source) in reads {
        waiting[reader as usize] += 1;
        stands[source as usize] += 1;
    }
    let mut sum = 0;
    for stand in stands.iter_mut() {
        sum += *stand;
        *stand = sum;
    }
    // From the last, so that each shape's readers stand in the order given.
    for &(reader, source) in reads.iter().rev() {
        stands[source as usize] -= 1;
        readers[stands[source as usize] as usize] = reader;
    }
    let mut found = 0;
    for (shape, &left) in waiting.iter().enumerate() {
        if left == 0 {
            order[found] = shape as u32;
            found += 1;
        }
    }
    let mut done = 0;
    while done < found {
        let shape = order[done] as usize;
        done += 1;
        for &reader in &readers[stands[shape] as usize..stands[shape + 1] as usize] {
            waiting[reader as usize] -= 1;
            if waiting[reader as usize] == 0 {
                order[found] = reader;
                found += 1;
            }
        }
    }
    found
}

#[cfg(test)]
#[path = "order_tests.rs"]
mod tests;

#[cfg(kani)]
#[path = "order_proofs.rs"]
mod proofs;
