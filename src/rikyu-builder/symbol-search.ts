// Finding a symbol in the list by its name (SPECIFICATION.md, Sheet).

/** How many symbols there are before the list has a field to find one by. */
export const SEARCHED_FROM = 9;

/** Whether `name` has in it what is `typed`, in any case; nothing typed is in every name. */
export const nameHolds = (name: string, typed: string): boolean => name.toLowerCase().includes(typed.trim().toLowerCase());
