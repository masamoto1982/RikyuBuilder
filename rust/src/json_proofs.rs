//! RB-VER-005-L — what counts as a JSON number, for Kani: every text of up to
//! seven characters, the shortest with every part of one (`-0.1e+1`).

use super::*;

/// The grammar of RFC 8259 as an automaton: the state after each character,
/// and the longest prefix that ends in a state that may end a number.
fn by_the_grammar(text: &[u16]) -> usize {
    #[derive(Clone, Copy, PartialEq)]
    enum At {
        Start,
        Minus,
        Zero,
        Whole,
        Point,
        Part,
        Power,
        Sign,
        Exponent,
    }
    let mut state = At::Start;
    let mut accepted = 0;
    for (at, &c) in text.iter().enumerate() {
        let digit = (0x30..=0x39).contains(&c);
        state = match state {
            At::Start if c == 0x2d => At::Minus,
            At::Start | At::Minus if c == 0x30 => At::Zero,
            At::Start | At::Minus | At::Whole if digit => At::Whole,
            At::Zero | At::Whole if c == 0x2e => At::Point,
            At::Point | At::Part if digit => At::Part,
            At::Zero | At::Whole | At::Part if c == 0x65 || c == 0x45 => At::Power,
            At::Power if c == 0x2b || c == 0x2d => At::Sign,
            At::Power | At::Sign | At::Exponent if digit => At::Exponent,
            _ => return accepted,
        };
        if matches!(state, At::Zero | At::Whole | At::Part | At::Exponent) {
            accepted = at + 1;
        }
    }
    accepted
}

#[kani::proof]
#[kani::unwind(9)]
fn a_number_is_scanned_by_the_grammar() {
    let text: [u16; 7] = kani::any();
    let len: usize = kani::any();
    kani::assume(len <= 7);
    let text = &text[..len];
    match scan_number(text) {
        Some(Numeral { whole, part, end }) => {
            assert_eq!(end, by_the_grammar(text));
            assert!(0 < whole && whole <= part && part <= end && end <= len);
        }
        None => assert_eq!(by_the_grammar(text), 0),
    }
}
