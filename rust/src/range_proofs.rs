//! RB-VER-007-K — which values a slider can stand at, for Kani. As with
//! rounding, the functions that run on `BigInt` in the app are proved here on
//! machine words, for every bound and step of small fractions.

use super::*;

fn any_fraction() -> (i32, i32) {
    let (n, d): (i8, i8) = (kani::any(), kani::any());
    kani::assume((-15..=15).contains(&n) && (1..=6).contains(&d));
    (i32::from(n), i32::from(d))
}

/// The steps are all that fit: the last value is not past the greatest, and one more would be.
#[kani::proof]
fn the_steps_are_all_that_fit() {
    let (min, max, step) = (any_fraction(), any_fraction(), any_fraction());
    // min + k·step ≤ max, over the common denominator.
    let fits = |k: i32| (min.0 * step.1 + k * step.0 * min.1) * max.1 <= max.0 * min.1 * step.1;
    match steps_between((&min.0, &min.1), (&max.0, &max.1), (&step.0, &step.1)) {
        Ok(steps) => {
            assert!(step.0 > 0 && fits(0));
            assert!(fits(steps as i32) && !fits(steps as i32 + 1));
        }
        Err(NoRange::Step) => assert!(step.0 <= 0),
        Err(NoRange::Backwards) => assert!(!fits(0)),
        Err(NoRange::TooMany) => unreachable!("no range of these holds a million steps"),
    }
}

/// A million steps are allowed and one more is not.
#[kani::proof]
fn a_range_holds_a_million_steps_at_most() {
    let max: i64 = kani::any();
    kani::assume(max >= 0);
    let steps = steps_between((&0i64, &1), (&max, &1), (&1, &1));
    assert_eq!(steps, if max <= 1_000_000 { Ok(max as u32) } else { Err(NoRange::TooMany) });
}

/// Every float a drag can give, and every number of steps.
#[kani::proof]
fn a_notch_is_the_nearest_within_the_range() {
    let (steps, notch): (u32, f64) = (kani::any(), kani::any());
    let kept = clamp_notch(steps, notch);
    assert!(kept <= steps);
    if notch.is_finite() && notch >= 0.0 && notch <= f64::from(steps) {
        let off = f64::from(kept) - notch;
        assert!(off > -0.5 && off <= 0.5);
    } else if notch.is_finite() {
        assert_eq!(kept, if notch < 0.0 { 0 } else { steps });
    } else {
        assert_eq!(kept, 0);
    }
}
