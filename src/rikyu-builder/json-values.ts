// JSON typed into a shape (SPECIFICATION.md): text that is
// one JSON object or array is that value, as text that names a date is that
// date, whatever language the formulas are in. Rikyu Builder carries JSON in
// for every guest, so no guest needs a Word or a function of its own for it.
// A number is the exact rational it spells (`0.1` is 1/10, never a float), an
// object a Record keyed by its member names in order, an array a List, a
// string a String, `true`/`false` truth values and `null` NIL, except as an
// object member, which a `null` leaves out (a key with nothing under it is
// no key, in Ajisai's Records as in Lua's tables). It is read by
// the core (rust/src/json.rs).

import { readJson } from './core';
import type { GuestValue } from './guest-language';

/**
 * The value `text` names when it is one JSON object or array, or null. A
 * bare number, string or truth value is left to the formula's language,
 * which writes those itself.
 */
export const jsonLiteral = (text: string): GuestValue | null => {
    const trimmed = text.trim();
    if (!trimmed.startsWith('{') && !trimmed.startsWith('[')) return null;
    const read = readJson(trimmed);
    return read === null ? null : JSON.parse(read) as GuestValue;
};
