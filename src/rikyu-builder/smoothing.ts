// Smoothing (SPECIFICATION.md, Sheet): an outline drawn in toward a circle.
// Each point of it moves inward as fast as the outline bends there
// (curve-shortening flow), which wears what is small away first, never makes
// an outline cross itself, and ends every outline at a circle: a corner is
// rounded, a hand's tremor goes, and the further it runs the simpler the form
// is. How far it runs is said as the radius it rounds a square corner by.
//
// The outline given is not changed: what is kept is the outline as it was
// drawn and the radius, so that the radius can be made smaller again.

type Point = readonly [number, number];
type Ring = readonly Point[];

/** How long the flow runs, in square pixels, to round a square corner by a radius of one: an arc's corner lies as far back. */
export const PACE = 0.165;
const STEPS = 40;
/** Of a radius that leaves nothing but a circle, the part past which an outline is led to the ellipse its box holds. */
const LEADING = 0.7;
/** How far, in pixels, a smoothed outline's points left out may lie off it. */
const FINE = 0.05;

const apart = (a: Point, b: Point): number => Math.hypot(a[0] - b[0], a[1] - b[1]);

/**
 * `points` with those that hardly bend it left out (Ramer–Douglas–Peucker,
 * within `tolerance`).
 */
export const simplifyRun = (points: readonly Point[], tolerance: number): Point[] => {
    if (points.length <= 2) return [...points];
    const keep = new Array<boolean>(points.length).fill(false);
    keep[0] = true;
    keep[points.length - 1] = true;
    const stack: [number, number][] = [[0, points.length - 1]];
    while (stack.length > 0) {
        const [first, last] = stack.pop()!;
        const [a, b] = [points[first]!, points[last]!];
        const run = apart(a, b);
        let far = -1;
        let farthest = tolerance;
        for (let i = first + 1; i < last; i += 1) {
            const p = points[i]!;
            // Off the run itself, not the endless line through it, so a stroke that doubles back keeps its turn.
            const along = run === 0 ? 0 : Math.max(0, Math.min(1, ((p[0] - a[0]) * (b[0] - a[0]) + (p[1] - a[1]) * (b[1] - a[1])) / (run * run)));
            const off = apart(p, [a[0] + along * (b[0] - a[0]), a[1] + along * (b[1] - a[1])]);
            if (off > farthest) {
                far = i;
                farthest = off;
            }
        }
        if (far >= 0) {
            keep[far] = true;
            stack.push([first, far], [far, last]);
        }
    }
    return points.filter((_, i) => keep[i]);
};

const areaOf = (ring: Ring): number => ring.reduce((sum, [x, y], i) => {
    const [nx, ny] = ring[(i + 1) % ring.length]!;
    return sum + (x * ny - nx * y) / 2;
}, 0);
const lengthOf = (ring: Ring): number => ring.reduce((sum, point, i) => sum + apart(point, ring[(i + 1) % ring.length]!), 0);
const boxOf = (ring: Ring): { x: number; y: number; width: number; height: number } => {
    const xs = ring.map(([x]) => x);
    const ys = ring.map(([, y]) => y);
    const [x, y] = [Math.min(...xs), Math.min(...ys)];
    return { x, y, width: Math.max(...xs) - x, height: Math.max(...ys) - y };
};

/** The radius, in pixels, from which nothing is left of `ring` but the circle, or the ellipse, its box holds. */
export const fullRadius = (ring: Ring): number => Math.sqrt(Math.abs(areaOf(ring)) / (2 * Math.PI * PACE));

/** `count` points evenly spaced along `ring`. */
const evenly = (ring: Ring, count: number): Point[] => {
    const step = lengthOf(ring) / count;
    const out: Point[] = [];
    let side = 0;
    let before = 0;
    let long = apart(ring[0]!, ring[1 % ring.length]!);
    for (let i = 0; i < count; i += 1) {
        while (side < ring.length - 1 && before + long <= step * i) {
            before += long;
            side += 1;
            long = apart(ring[side]!, ring[(side + 1) % ring.length]!);
        }
        const [a, b] = [ring[side]!, ring[(side + 1) % ring.length]!];
        const along = long > 0 ? Math.min(1, (step * i - before) / long) : 0;
        out.push([a[0] + along * (b[0] - a[0]), a[1] + along * (b[1] - a[1])]);
    }
    return out;
};

/** The ring x for which (1 + 2c)·x[i] - c·(x[i-1] + x[i+1]) is `ring`: one step of the flow, steady however long it is. */
const flowed = (ring: Ring, c: number): Point[] => {
    // The cyclic tridiagonal system, by Sherman and Morrison's correction of a plain one.
    const n = ring.length;
    const middle = 1 + 2 * c;
    const upper = new Float64Array(n);
    const xs = new Float64Array(n);
    const ys = new Float64Array(n);
    const wrap = new Float64Array(n);
    let pivot = 2 * middle;
    upper[0] = -c / pivot;
    xs[0] = ring[0]![0] / pivot;
    ys[0] = ring[0]![1] / pivot;
    wrap[0] = -middle / pivot;
    for (let i = 1; i < n; i += 1) {
        const last = i === n - 1;
        pivot = (last ? middle + (c * c) / middle : middle) + c * upper[i - 1]!;
        upper[i] = -c / pivot;
        xs[i] = (ring[i]![0] + c * xs[i - 1]!) / pivot;
        ys[i] = (ring[i]![1] + c * ys[i - 1]!) / pivot;
        wrap[i] = ((last ? -c : 0) + c * wrap[i - 1]!) / pivot;
    }
    for (let i = n - 2; i >= 0; i -= 1) {
        xs[i]! -= upper[i]! * xs[i + 1]!;
        ys[i]! -= upper[i]! * ys[i + 1]!;
        wrap[i]! -= upper[i]! * wrap[i + 1]!;
    }
    const share = c / middle;
    const under = 1 + wrap[0]! + share * wrap[n - 1]!;
    const fx = (xs[0]! + share * xs[n - 1]!) / under;
    const fy = (ys[0]! + share * ys[n - 1]!) / under;
    return ring.map((_, i) => [xs[i]! - fx * wrap[i]!, ys[i]! - fy * wrap[i]!] as const);
};

/** `ring`, in pixels, smoothed by `radius` pixels, touching the four sides of the box it touched before. */
export const smoothRing = (ring: Ring, radius: number): Ring => {
    const box = boxOf(ring);
    const full = fullRadius(ring);
    if (!(radius > 0) || ring.length < 3 || box.width <= 0 || box.height <= 0 || full === 0) return ring;
    const [cx, cy] = [box.x + box.width / 2, box.y + box.height / 2];
    if (radius >= full * 0.999) {
        return Array.from({ length: 96 }, (_, i) => [cx + (box.width / 2) * Math.cos((i * Math.PI) / 48), cy + (box.height / 2) * Math.sin((i * Math.PI) / 48)] as const);
    }
    const length = lengthOf(ring);
    const count = Math.round(Math.max(96, Math.min(600, length / Math.max(1, radius / 5))));
    // The outline is gone at `end`: nearing it, the steps shorten with what is left.
    const end = PACE * full * full;
    const late = Math.log(1 - (radius / full) ** 2);
    let now = ring;
    let time = 0;
    for (let i = 1; i <= STEPS; i += 1) {
        const next = end * (1 - Math.exp(late * (i / STEPS) ** 2));
        const spacing = lengthOf(now) / count;
        now = flowed(evenly(now, count), (next - time) / (spacing * spacing));
        time = next;
    }
    // It has drawn in from its box, and fills it again; a long one, which reaches a circle only as it vanishes, is led to the ellipse.
    const near = Math.max(0, (radius / full - LEADING) / (1 - LEADING));
    const led = near * near * (3 - 2 * near);
    const fitted = (points: Ring, reached: (across: number, down: number) => number): Ring => {
        const drawn = boxOf(points);
        return points.map(([x, y]): Point => {
            const across = ((x - drawn.x) / drawn.width) * 2 - 1;
            const down = ((y - drawn.y) / drawn.height) * 2 - 1;
            const reach = reached(across, down);
            return [cx + (across * reach * box.width) / 2, cy + (down * reach * box.height) / 2];
        });
    };
    const plain = fitted(now, () => 1);
    const placed = led === 0 ? plain : fitted(fitted(now, (across, down) => 1 + led * (1 / (Math.hypot(across, down) || 1) - 1)), () => 1);
    const half = placed.length >> 1;
    return [...simplifyRun(placed.slice(0, half + 1), FINE).slice(0, -1), ...simplifyRun([...placed.slice(half), placed[0]!], FINE).slice(0, -1)];
};

const inside = ([x, y]: Point, ring: Ring): boolean => ring.reduce((within, [ax, ay], i) => {
    const [bx, by] = ring[(i + 1) % ring.length]!;
    return ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax ? !within : within;
}, false);
/** Where `a` lies to `b`: how many of its points are in it, as all, some or none. */
const lies = (a: Ring, b: Ring): 'in' | 'out' | 'across' => {
    const within = a.filter((point) => inside(point, b)).length;
    return within === 0 ? 'out' : within === a.length ? 'in' : 'across';
};
const places = (rings: readonly Ring[]): string => rings.map((a) => rings.map((b) => (a === b ? '' : lies(a, b))).join()).join();

/**
 * `rings`, in pixels, each smoothed by `radius`; where that would take a
 * hole out of the outline it is in, or lay two parts over one another, by
 * as much less as leaves each where it lay.
 */
export const smoothRings = (rings: readonly Ring[], radius: number): readonly Ring[] => {
    if (rings.length < 2) return rings.map((ring) => smoothRing(ring, radius));
    const stood = places(rings);
    for (let less = radius; less > 1; less *= 0.7) {
        const smoothed = rings.map((ring) => smoothRing(ring, less));
        if (places(smoothed) === stood) return smoothed;
    }
    return rings;
};

const known = new WeakMap<readonly Ring[], Map<string, readonly Ring[]>>();
/** The same of `rings` given, and answered, as fractions of a `width` by `height` box; worked out once for each size and radius. */
export const smoothedOutline = (rings: readonly Ring[], width: number, height: number, radius: number): readonly Ring[] => {
    const key = `${width} ${height} ${radius}`;
    let sizes = known.get(rings);
    if (!sizes) known.set(rings, sizes = new Map());
    const before = sizes.get(key);
    if (before) return before;
    const round = (at: number): number => Math.round(at * 1e5) / 1e5;
    const made = smoothRings(rings.map((ring) => ring.map(([x, y]) => [x * width, y * height] as const)), radius)
        .map((ring) => ring.map(([x, y]) => [round(x / width), round(y / height)] as const));
    if (sizes.size >= 16) sizes.clear();
    sizes.set(key, made);
    return made;
};
