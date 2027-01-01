// The pictures of the workbook's symbols as they now stand, kept between one
// painting and the next: each is worked out again only when its symbol has
// changed, and then wears another number, by which the canvas knows the
// shapes that show it are to be drawn again. And the images in them, loaded
// once by their data URLs.

import type { SymbolOf } from './draw-items';
import { artOf, type PictureOf, type SymbolArt } from './symbol-art';
import { noSuchSymbol, saveSymbols, type CardSymbol } from './symbols';

export interface SymbolPictures {
    /** Takes the symbols as they now stand; answers whether any is not as it was. */
    readonly refresh: (symbols: readonly CardSymbol[]) => boolean;
    /** The picture of the symbol `name` (null while nothing is in it) and its number; none where there is no such symbol. */
    readonly of: (name: string) => { readonly art: SymbolArt | null; readonly version: number } | undefined;
    /** The same, for a drawing's `use`. */
    readonly symbolOf: SymbolOf;
    readonly pictureOf: PictureOf;
    /** A number that is another whenever the symbols are. */
    readonly latest: () => number;
}

/** The pictures; `loaded` once an image in one, asked for before, can be painted. */
export const symbolPictures = (loaded: () => void): SymbolPictures => {
    let known = new Map<string, { readonly from: string; readonly art: SymbolArt | null; readonly version: number }>();
    let names: readonly CardSymbol[] = [];
    let versions = 0;
    const images = new Map<string, HTMLImageElement>();
    const of: SymbolPictures['of'] = (name) => known.get(name.toLowerCase());
    let turns = 0;
    return {
        of,
        latest: () => turns,
        refresh: (symbols) => {
            const before = known;
            names = symbols;
            known = new Map(symbols.map((symbol) => {
                const key = symbol.name.toLowerCase();
                const from = JSON.stringify(saveSymbols([symbol]));
                const was = before.get(key);
                return [key, was?.from === from ? was : { from, art: artOf(symbol.cards, symbol.base), version: (versions += 1) }];
            }));
            const changed = known.size !== before.size || [...known].some(([key, each]) => before.get(key) !== each);
            if (changed) turns += 1;
            return changed;
        },
        symbolOf: (name) => {
            const found = of(name);
            return found ? found.art : { problem: noSuchSymbol(name, names) };
        },
        pictureOf: (src) => {
            const there = images.get(src);
            if (there) return there.complete && there.naturalWidth > 0 ? there : null;
            const image = new Image();
            images.set(src, image);
            image.addEventListener('load', loaded);
            image.src = src;
            return null;
        }
    };
};
