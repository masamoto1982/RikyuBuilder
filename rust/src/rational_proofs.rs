//! RB-VER-002-K — rounding, and the exact value of a float, for Kani.
//!
//! `round_ratio` is the very function that runs on `BigInt` in the app, here
//! on machine words: its source is one, so what is proved is its steps, not
//! `num-bigint`'s arithmetic.

use super::*;

/// The nearest whole number, a tie up, and exact only when nothing is over.
#[kani::proof]
fn rounding_is_to_the_nearest() {
    let (n, d): (u8, u8) = (kani::any(), kani::any());
    let (n, d) = (i32::from(n), i32::from(d));
    kani::assume(d > 0);
    let (kept, exact) = round_ratio(&n, &d);
    // kept - 1/2 ≤ n/d < kept + 1/2
    assert!((2 * kept - 1) * d <= 2 * n && 2 * n < (2 * kept + 1) * d);
    assert_eq!(exact, kept * d == n);
}

/// Every finite float there is: put together again, its parts are the very
/// same bits, and nothing is left to reduce.
#[kani::proof]
fn a_float_is_its_parts() {
    let bits: u64 = kani::any();
    let size = bits & !(1 << 63);
    match float_parts(bits) {
        None => assert!(size >= 0x7ff << 52),
        Some(FloatParts { mantissa: 0, exponent, negative }) => assert!(size == 0 && exponent == 0 && !negative),
        Some(FloatParts { negative, mantissa, exponent }) => {
            assert_eq!(negative, bits >> 63 == 1);
            assert!(mantissa < 1 << 53 && (exponent >= 0 || mantissa & 1 == 1));
            // The first bit of the mantissa stands at 2^top.
            let top = 63 - mantissa.leading_zeros() as i32 + exponent;
            let (biased, fraction) = if top < -1022 {
                (0, mantissa << (exponent + 1074))
            } else {
                ((top + 1023) as u64, (mantissa << (52 - (63 - mantissa.leading_zeros()))) ^ 1 << 52)
            };
            assert_eq!(biased << 52 | fraction, size);
        }
    }
}
