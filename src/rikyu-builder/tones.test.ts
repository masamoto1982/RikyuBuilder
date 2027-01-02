// RB-VER-023-A (docs/quality/TRACEABILITY_MATRIX.md)

import { describe, expect, it } from 'vitest';
import { readStyle, styleCards, DEFAULT_STYLE, type Card } from './card-model';
import { paintDrawing, readDrawing, hasPatterns } from './draw-items';
import { readDrive } from './effects';
import { patternView } from './fill-layer';
import type { GuestValue } from './guest-language';
import { hasJapanese } from './menu-text';
import { patternChosen, PATTERN_FIELDS, PATTERN_KIND_NAMES, withNumber } from './pattern-menu';
import {
    dotRadius, DOTS_TOUCH, groundColor, isSeenThrough, paintPattern, patternKind, patternPath, PATTERNS, readPattern, samePlace, savedFill, tracePattern,
    type Box, type Pattern, type PatternKind, type Tone
} from './tones';

const num = (n: number): GuestValue => ({ t: 'float', v: n });
const str = (v: string): GuestValue => ({ t: 'str', v });
const list = (...items: GuestValue[]): GuestValue => ({ t: 'list', items });
const nums = (...ns: number[]): GuestValue => list(...ns.map(num));
const rec = (entries: Record<string, GuestValue>): GuestValue & { t: 'record' } => ({ t: 'record', entries: Object.entries(entries).map(([key, value]) => [str(key), value] as const) });
const show = (value: GuestValue): string => JSON.stringify(value);
const KINDS = Object.keys(PATTERNS) as PatternKind[];
const BOX: Box = { x: 0, y: 0, width: 160, height: 120 };

interface Traced { readonly circles: { x: number; y: number; r: number; hole: boolean }[]; readonly polygons: (readonly number[])[] }
const traced = (pattern: Pattern, box: Box = BOX, window: Box = box): Traced => {
    const all: Traced = { circles: [], polygons: [] };
    tracePattern(pattern, box, window, {
        circle: (x, y, r, hole) => all.circles.push({ x, y, r, hole }),
        polygon: (points) => all.polygons.push(points)
    });
    return all;
};
const inside = (points: readonly number[], x: number, y: number): boolean => {
    let odd = false;
    for (let i = 0, j = points.length - 2; i < points.length; j = i, i += 2) {
        const [ax, ay, bx, by] = [points[i]!, points[i + 1]!, points[j]!, points[j + 1]!];
        if ((ay > y) !== (by > y) && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) odd = !odd;
    }
    return odd;
};
/** How much of `where`, in percent, is inked, by looking at points all over it. */
const inked = (pattern: Pattern, where: Box, box: Box = BOX): number => {
    const { circles, polygons } = traced(pattern, box);
    // No count of points shared with the pitches tried, so the points do not all fall on one part of a dot.
    const reach = 127;
    let dark = 0;
    for (let i = 0; i < reach; i += 1) {
        for (let j = 0; j < reach; j += 1) {
            const [x, y] = [where.x + ((i + 0.5) * where.width) / reach, where.y + ((j + 0.5) * where.height) / reach];
            const within = circles.filter((each) => Math.hypot(each.x - x, each.y - y) < each.r);
            if (!within.some((each) => each.hole) && (within.length > 0 || polygons.some((each) => inside(each, x, y)))) dark += 1;
        }
    }
    return (100 * dark) / (reach * reach);
};

describe('RB-VER-023-A: reading a pattern', () => {
    it('gives each kind its usual parts where they are not said', () => {
        expect(readPattern(rec({ tone: str('dots') }))).toEqual(PATTERNS.dots);
        expect(readPattern(rec({ tone: str('Lines') }))).toEqual(PATTERNS.lines);
        expect(readPattern(rec({ tone: str('dots'), density: nums(10, 60) }))).toEqual(PATTERNS.gradient);
        expect(readPattern(rec({ lines: str('focus') }))).toEqual(PATTERNS.focus);
        expect(readPattern(rec({ lines: str('speed'), vary: { t: 'nil' } }))).toEqual(PATTERNS.speed);
        for (const kind of KINDS) expect(patternKind(PATTERNS[kind])).toBe(kind);
    });

    it('reads colours as a drawing does, and exact numbers', () => {
        expect(readPattern(rec({ tone: str('dots'), Density: { t: 'num', n: '25', d: '2' }, colour: str('blue'), ground: str('none') })))
            .toEqual({ ...PATTERNS.dots, density: 12.5, color: 'blue-3', ground: 'none' });
    });

    it.each<[string, GuestValue & { t: 'record' }, RegExp]>([
        ['neither', rec({ density: num(3) }), /a pattern is \{ tone: 'dots' \}/u],
        ['both', rec({ tone: str('dots'), lines: str('focus') }), /a pattern is/u],
        ['no such tone', rec({ tone: str('dot') }), /^tone is 'dots' or 'lines'$/u],
        ['no such lines', rec({ lines: str('rays') }), /^lines is 'focus' or 'speed'$/u],
        ['too dense', rec({ tone: str('dots'), density: num(101) }), /^density is a number from 0 to 100$/u],
        ['a density of three', rec({ tone: str('dots'), density: nums(1, 2, 3) }), /density is .*, or two of them/u],
        ['two densities of lines', rec({ tone: str('lines'), density: nums(1, 2) }), /^density is a number/u],
        ['too fine', rec({ tone: str('dots'), pitch: num(1) }), /^pitch is a number from 4 to 200$/u],
        ['half a line', rec({ lines: str('focus'), count: num(1.5) }), /^count is a whole number from 1 to 1000$/u],
        ['no point', rec({ lines: str('focus'), at: num(5) }), /^at is \[ across down \]/u],
        ['a point not of numbers', rec({ lines: str('focus'), at: list(num(1), str('x')) }), /^at is/u],
        ['no colour', rec({ tone: str('dots'), color: str('no-such') }), /^color is not a colour; use a palette name/u],
        ['a key of another', rec({ tone: str('dots'), toward: num(90), seed: num(1) }), /^toward, seed are not keys this pattern reads; it reads tone, density/u],
        ['one key of none', rec({ lines: str('speed'), inner: num(4) }), /^inner is not a key/u],
        ['a key not a name', { t: 'record', entries: [[num(1), num(2)]] }, /keys are names/u]
    ])('says what is wrong: %s', (_name, value, problem) => {
        expect(readPattern(value)).toEqual({ problem: expect.stringMatching(problem) });
    });

    it('reads a saved fill back, keeping the parts that are sound', () => {
        for (const kind of KINDS) expect(savedFill(JSON.parse(JSON.stringify(PATTERNS[kind])))).toEqual(PATTERNS[kind]);
        expect(savedFill({ tone: 'dots', density: 12, pitch: 'x', ink: 1 })).toEqual({ ...PATTERNS.dots, density: 12 });
        for (const wrong of [null, 3, [], {}, 'no-such', { tone: 'x' }]) expect(savedFill(wrong)).toBeNull();
        expect(readStyle({ fill: PATTERNS.focus }).fill).toEqual(PATTERNS.focus);
        expect(readStyle({ fill: 'blue-2' }).fill).toBe('blue-2');
        expect(readStyle({ fill: { tone: 'x' } }).fill).toBe(DEFAULT_STYLE.fill);
    });

    it('is the fill an effect drives, and no other colour', () => {
        expect(readDrive('fill', rec({ tone: str('dots') }))).toEqual({ fill: PATTERNS.dots });
        expect(readDrive('fill', rec({ tone: str('dot') }))).toEqual({ problem: "Fill: tone is 'dots' or 'lines'" });
        expect(readDrive('line', rec({ tone: str('dots') }))).toHaveProperty('problem');
    });

    it('is the same fill when it says the same', () => {
        const card = { style: { ...DEFAULT_STYLE, fill: PATTERNS.dots } } as unknown as Card;
        expect(styleCards([card], 'fill', { ...PATTERNS.dots })).toBe(false);
        expect(styleCards([card], 'fill', PATTERNS.lines)).toBe(true);
    });

    it('lets what is behind show where its ground is none', () => {
        expect([isSeenThrough('none'), isSeenThrough('white'), isSeenThrough(PATTERNS.dots), isSeenThrough({ ...PATTERNS.dots, ground: 'none' })]).toEqual([true, false, false, true]);
        expect([groundColor({ ...PATTERNS.dots, ground: 'none' }), groundColor('#123456')]).toEqual(['transparent', '#123456']);
    });
});

describe('RB-VER-023-A: where dots and lines lie', () => {
    it.each([5, 30, 60, 78, 79, 90, 97])('dots of density %d ink that much of the area', (density) => {
        // Whole steps of the lattice, so that no edge tips the count.
        const where = { x: 20, y: 20, width: 80, height: 80 };
        expect(Math.abs(inked({ ...PATTERNS.dots, density, angle: 0, pitch: 16 }, where) - density)).toBeLessThan(1.5);
    });
    it.each([5, 50, 95, 100])('lines of density %d ink that much of the area', (density) => {
        expect(Math.abs(inked({ ...PATTERNS.lines, density, angle: 0, pitch: 20 }, { x: 20, y: 20, width: 80, height: 80 }) - density)).toBeLessThan(1.5);
    });

    it('draws dots up to where they touch, and round holes past it', () => {
        expect(dotRadius(DOTS_TOUCH, 8)).toBeCloseTo(4);
        expect(traced({ ...PATTERNS.dots, density: 78 }).circles.every((each) => !each.hole && each.r < 4)).toBe(true);
        const dark = traced({ ...PATTERNS.dots, density: 79 });
        expect(dark.circles.every((each) => each.hole)).toBe(true);
        expect(dark.polygons).toHaveLength(1);
        expect(traced({ ...PATTERNS.dots, density: 0 })).toEqual({ circles: [], polygons: [] });
        expect(traced({ ...PATTERNS.dots, density: 100 }).circles).toEqual([]);
        expect(traced({ ...PATTERNS.lines, density: 0 }).polygons).toEqual([]);
    });

    it('runs from one density to the other, the way it is told', () => {
        const tone: Pattern = { ...PATTERNS.gradient, density: [0, 100], pitch: 8 };
        const band = (y: number): Box => ({ x: 20, y, width: 120, height: 12 });
        const down = [6, 42, 66, 102].map((y) => inked(tone, band(y)));
        [10, 40, 60, 90].forEach((about, index) => expect(Math.abs(down[index]! - about)).toBeLessThan(6));
        const left = inked({ ...tone, toward: 180 }, { x: 0, y: 20, width: 16, height: 80 });
        expect(left).toBeGreaterThan(85);
    });

    it('stands on the page, so two boxes side by side share one lattice', () => {
        const dots = ({ circles }: Traced): Set<string> => new Set(circles.map(({ x, y }) => `${x.toFixed(3)},${y.toFixed(3)}`));
        const whole = dots(traced(PATTERNS.dots));
        for (const half of [{ ...BOX, width: 72 }, { ...BOX, x: 72, width: 88 }]) for (const each of dots(traced(PATTERNS.dots, half))) {
            const [x] = each.split(',').map(Number);
            if (x! > 0 && x! < 160) expect(whole.has(each) || Number(each.split(',')[1]) < 0 || Number(each.split(',')[1]) > 120).toBe(true);
        }
    });

    it('looks the same round the place near 0, 0 that stands for a place on the page', () => {
        for (const tone of [PATTERNS.dots, { ...PATTERNS.lines, angle: 17, pitch: 11 }] as Tone[]) {
            for (const [x, y] of [[0, 0], [8, 0], [400, 136], [-24, 1000]] as const) {
                const near = samePlace(tone, x, y);
                expect(Math.hypot(near.x, near.y)).toBeLessThanOrEqual(tone.pitch * Math.SQRT2 + 1e-6);
                const turn = (tone.angle * Math.PI) / 180;
                for (const way of [turn, turn + Math.PI / 2]) {
                    const steps = ((x - near.x) * Math.cos(way) + (y - near.y) * Math.sin(way)) / tone.pitch;
                    expect(Math.abs(steps - Math.round(steps))).toBeLessThan(1e-6);
                }
            }
        }
    });

    it('draws an even tone once for a shape wherever it is, and the rest as its box lies', () => {
        const [here, there] = [{ x: 0, y: 0, width: 80, height: 40 }, { x: 24, y: 88, width: 80, height: 40 }];
        expect(patternView(PATTERNS.dots, here).drawn).toEqual(patternView(PATTERNS.dots, there).drawn);
        expect(patternView({ ...PATTERNS.dots, angle: 30 }, here).view).not.toBe(patternView({ ...PATTERNS.dots, angle: 30 }, there).view);
        const { drawn, view } = patternView({ ...PATTERNS.gradient, angle: 30 }, there);
        expect(view).toBe(`${drawn.x} ${drawn.y} 80 40`);
        expect(patternView(PATTERNS.focus, there)).toMatchObject({ view: '0 0 80 40', drawn: here });
    });

    it('is the same for a seed, every time, and another for another', () => {
        for (const pattern of [PATTERNS.focus, PATTERNS.speed]) {
            expect(patternPath(pattern, BOX)).toBe(patternPath({ ...pattern }, BOX));
            expect(patternPath({ ...pattern, seed: 2 }, BOX)).not.toBe(patternPath(pattern, BOX));
        }
        // What was drawn once is drawn so from then on: a change here changes every kept workbook.
        expect(patternPath({ ...PATTERNS.focus, count: 1 }, BOX)).toMatchInlineSnapshot(`"M109.072 85.425 170.326 111.548 143.122 142.653z"`);
        expect(patternPath({ ...PATTERNS.speed, count: 1 }, BOX)).toMatchInlineSnapshot(`"M0 67.658 134.683 73.724 0 79.79z"`);
    });

    it('gathers focus lines on their point, clear within an ellipse, past the box all round', () => {
        const { polygons } = traced({ ...PATTERNS.focus, at: [25, 50], inner: 40, vary: 0 });
        expect(polygons).toHaveLength(60);
        for (const [x, y, ax, ay] of polygons as [number, number, number, number][]) {
            expect(Math.hypot((x - 40) / 80, (y - 60) / 60)).toBeCloseTo(0.4);
            expect(ax < 0 || ax > 160 || ay < 0 || ay > 120).toBe(true);
        }
        expect(traced({ ...PATTERNS.focus, inner: 0, vary: 0 }).polygons.every(([x, y]) => x === 80 && y === 60)).toBe(true);
        // Clear past the corners, none is left.
        expect(traced({ ...PATTERNS.focus, inner: 200, vary: 0 }).polygons).toEqual([]);
    });

    it('runs speed lines from edge to edge, shorter by no more than told', () => {
        const ends = (vary: number): number[] => traced({ ...PATTERNS.speed, vary }).polygons.map((points) => points[2]!);
        expect(ends(0).every((x) => x === 160)).toBe(true);
        expect(ends(30).every((x) => x > 160 * 0.7 && x <= 160)).toBe(true);
        expect(new Set(ends(30)).size).toBe(30);
    });
});

describe('RB-VER-023-A: a drawing filled with patterns', () => {
    const drawing = (value: GuestValue) => readDrawing(value, show)!;
    it('reads one for each thing, colours among them, and says what is wrong', () => {
        const both = drawing(rec({ rect: list(nums(0, 50), num(0), num(40), num(40)), fill: list(rec({ tone: str('dots') }), str('none')) }));
        expect(both.items).toMatchObject([{ fill: PATTERNS.dots, line: null }, { fill: null, line: '#1f1f1f' }]);
        expect([hasPatterns(both), hasPatterns(drawing(rec({ rect: nums(0, 0, 1, 1), fill: str('red') })))]).toEqual([true, false]);
        expect(drawing(rec({ path: nums(0, 0, 9, 0, 9, 9), fill: rec({ tone: str('x') }) })).problems).toEqual(["Item 1: fill: tone is 'dots' or 'lines'"]);
        expect(drawing(rec({ text: str('A'), at: nums(0, 0), fill: rec({ tone: str('dots') }) })).problems).toEqual([expect.stringMatching(/fill is not a colour/u)]);
    });

    it('draws it within the thing, as far apart whatever the view, and the line over it', () => {
        const calls: [string, ...unknown[]][] = [];
        const context = new Proxy({}, { get: (_target, name: string) => (...args: unknown[]) => calls.push([name, ...args]), set: () => true }) as CanvasRenderingContext2D;
        const names = (): string[] => calls.map(([name]) => name);
        paintDrawing(context, drawing(list(rec({ view: nums(10, 10) }), rec({ rect: nums(2, 2, 4, 4), fill: rec({ tone: str('dots'), angle: num(0) }), line: str('red') }))), 200, 100);
        expect(names().filter((name) => name !== 'arc' && name !== 'moveTo' && name !== 'closePath')).toEqual(
            // The dots are more than are filled at once, so in two parts.
            ['save', 'beginPath', 'rect', 'save', 'clip', 'fillRect', 'beginPath', 'fill', 'beginPath', 'fill', 'restore', 'beginPath', 'rect', 'stroke', 'restore']);
        const centres = calls.filter(([name]) => name === 'arc').map(([, x, y]) => [x as number, y as number]);
        expect(centres.length).toBeGreaterThan(0);
        expect(centres.every(([x, y]) => Math.abs(x! / 8 - Math.round(x! / 8)) < 1e-9 && Math.abs(y! / 8 - Math.round(y! / 8)) < 1e-9)).toBe(true);
        calls.length = 0;
        // Lines gather on the middle of a path's own box, a gap in it passed over; without a ground, none is laid.
        paintDrawing(context, drawing(rec({ path: list(nums(20, 60, 60), list(num(10), num(10), num(50))), fill: rec({ lines: str('focus'), inner: num(0), vary: num(0), ground: str('none') }) })), 100, 100);
        expect(names()).not.toContain('fillRect');
        expect(calls.filter(([name]) => name === 'moveTo')[1]).toEqual(['moveTo', 40, 30]);
        calls.length = 0;
        paintDrawing(context, drawing(rec({ path: list({ t: 'nil' }, { t: 'nil' }), fill: rec({ tone: str('dots') }) })), 100, 100);
        expect(names()).toContain('fill');
    });
});

describe('RB-VER-023-A: a tone painted a part at a time', () => {
    type Path = { readonly circles: { x: number; y: number; r: number; hole: boolean }[]; readonly polygons: number[][] };
    const empty = (): Path => ({ circles: [], polygons: [] });
    /** The paths `paintPattern` fills, one after the other. */
    const filled = (pattern: Pattern, box: Box): Path[] => {
        const fills: Path[] = [];
        let path = empty();
        let corners: number[] = [];
        const context = {
            fillStyle: '',
            fillRect: () => undefined,
            beginPath: () => { path = empty(); },
            moveTo: (x: number, y: number) => { corners = [x, y]; },
            lineTo: (x: number, y: number) => { corners.push(x, y); },
            arc: (x: number, y: number, r: number, _from: number, _to: number, hole: boolean) => { path.circles.push({ x, y, r, hole }); corners = []; },
            closePath: () => { if (corners.length > 2) path.polygons.push(corners); },
            fill: () => { fills.push(path); }
        };
        paintPattern(context as unknown as CanvasRenderingContext2D, pattern, box, box);
        return fills;
    };
    /** Whether `path`, filled non-zero, inks the point. */
    const inks = ({ circles, polygons }: Path, x: number, y: number): boolean =>
        circles.reduce((turns, each) => (Math.hypot(each.x - x, each.y - y) < each.r ? turns + (each.hole ? -1 : 1) : turns), polygons.filter((each) => inside(each, x, y)).length) !== 0;

    const TONES: Tone[] = [10, 30, 60, 78, 79, 90].flatMap((density) => [0, 30, 45].map((angle): Tone => ({ ...PATTERNS.dots, density, angle })));
    const RUNS: Tone[] = [[0, 100], [90, 20], [85, 95]].map(([from, to], index): Tone => ({ ...PATTERNS.gradient, density: [from!, to!], angle: 15 * index }));

    it.each([...TONES, ...RUNS].map((tone) => [JSON.stringify([tone.density, tone.angle]), tone] as const))('is the picture one path of it is: %s', (_, tone) => {
        const fills = filled(tone, BOX);
        expect(fills.length).toBeGreaterThan(1);
        const { circles, polygons } = traced(tone);
        const whole: Path = { circles, polygons: polygons.map((each) => [...each]) };
        const differing: string[] = [];
        for (let x = 0.37; x < BOX.width; x += 2.71) for (let y = 0.41; y < BOX.height; y += 2.83) {
            if (fills.some((each) => inks(each, x, y)) !== inks(whole, x, y)) differing.push(`${x.toFixed(2)},${y.toFixed(2)}`);
        }
        expect(differing).toEqual([]);
    });

    it('never fills many dots at once, however many there are', () => {
        const page: Box = { x: 0, y: 0, width: 784, height: 1104 };
        for (const tone of [...TONES, ...RUNS]) {
            const fills = filled({ ...tone, pitch: 4 }, page);
            // 256, and no more past it than one band of an even ground holds.
            expect(Math.max(...fills.map(({ circles }) => circles.length))).toBeLessThan(1000);
            expect(fills.reduce((count, { circles }) => count + circles.length, 0)).toBeGreaterThan(40000);
        }
    });

    it('lays what is filled apart well over its neighbour, so that no seam shows', () => {
        const [first, second] = filled({ ...PATTERNS.dots, density: 90, angle: 0, pitch: 10 }, { ...BOX, width: 1600 });
        const foot = Math.max(...first!.polygons.flat().filter((_, index) => index % 2 === 1));
        const head = Math.min(...second!.polygons.flat().filter((_, index) => index % 2 === 1));
        expect(foot - head).toBeCloseTo(4);
    });
});

describe('RB-VER-023-A: the menu of patterns', () => {
    it('sets one part and leaves the rest, and refuses what the part cannot be', () => {
        const [from, to, toward] = PATTERN_FIELDS.gradient;
        expect(withNumber(PATTERNS.gradient, to!, 80)).toEqual({ ...PATTERNS.gradient, density: [10, 80] });
        expect(withNumber(PATTERNS.gradient, from!, 0)).toEqual({ ...PATTERNS.gradient, density: [0, 60] });
        expect(withNumber(PATTERNS.gradient, toward!, 0)).toEqual({ ...PATTERNS.gradient, toward: 0 });
        expect(withNumber(PATTERNS.dots, from!, 101)).toBeNull();
        expect(withNumber(PATTERNS.dots, from!, NaN)).toBeNull();
        expect(withNumber(PATTERNS.focus, PATTERN_FIELDS.focus.find((each) => each.part === 'count')!, 1.5)).toBeNull();
    });
    it('keeps the colours when another pattern is chosen', () => {
        expect(patternChosen('speed', { ...PATTERNS.dots, color: 'red-3', ground: 'none' })).toEqual({ ...PATTERNS.speed, color: 'red-3', ground: 'none' });
        expect(patternChosen('speed', 'blue-1')).toEqual(PATTERNS.speed);
    });
    it('has a field for every part, each with its Japanese', () => {
        for (const kind of KINDS) {
            const parts = new Set(PATTERN_FIELDS[kind].map((each) => each.part as string));
            expect([...parts, 'color', 'ground', 'tone' in PATTERNS[kind] ? 'tone' : 'lines'].sort()).toEqual(Object.keys(PATTERNS[kind]).sort());
            for (const name of [PATTERN_KIND_NAMES[kind], ...PATTERN_FIELDS[kind].map((each) => each.name)]) expect(hasJapanese(name), name).toBe(true);
        }
    });
});
