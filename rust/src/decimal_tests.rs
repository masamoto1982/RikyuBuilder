//! RB-VER-002-D — how a number is written.

use super::*;

fn number(n: i64, d: i64) -> (BigInt, BigInt) {
    (n.into(), d.into())
}

#[test]
fn a_number_is_exact_or_marked() {
    for (n, d, text) in [
        (1, 4, "0.25"),
        (1, 3, "≈0.3333333333"),
        (-2, 3, "≈-0.6666666667"),
        (0, 5, "0"),
        (3, 0, "1/0"),
        (0, 0, "0/0"),
        (6, -4, "-1.5"),
        (1, 3_000_000_000, "≈3.333333333e-10"),
    ] {
        let (n, d) = number(n, d);
        assert_eq!(show(&n, &d, SIGNIFICANT), text);
    }
}

#[test]
fn a_rounding_that_adds_a_digit_moves_the_exponent() {
    let nines = BigInt::from(9_999_999_999_999_999_u64) * pow10(4) + 1;
    assert_eq!(show(&nines, &BigInt::from(1), SIGNIFICANT), "≈1e20");
}

#[test]
fn places_are_kept_and_ties_go_away_from_zero() {
    for (n, d, places, text) in [(1, 3, 2, "≈0.33"), (1, 4, 2, "0.25"), (-1, 8, 2, "≈-0.13"), (-1, 1000, 2, "≈0.00"), (5, 2, 0, "≈3")] {
        let (n, d) = number(n, d);
        assert_eq!(show_fixed(&n, &d, places), text);
    }
}

#[test]
fn digits_are_grouped_before_the_point_only() {
    for (text, grouped) in [("≈-1234567.5678", "≈-1,234,567.5678"), ("999", "999"), ("1000", "1,000"), ("1/0", "1/0"), ("≈1.25e30", "≈1.25e30")] {
        assert_eq!(group_digits(text), grouped);
    }
}
