// The canvases that show a picture, a drawing's or a symbol's: each keeps how
// it was painted, so it can be painted again finer, when the page is enlarged
// and for the print. One with a pattern in it is painted as large as it is
// shown, so its dots and lines are as sharp as a shape's.

/** What a canvas shows: how it is painted, in CSS pixels `width` by `height`, and whether a pattern is in it. */
export interface Painted {
    readonly paint: (context: CanvasRenderingContext2D) => void;
    readonly width: number;
    readonly height: number;
    readonly patterned: boolean;
}

/** The classes of the canvases that show one. */
const PICTURES = 'canvas.card-drawing, canvas.card-symbol';
const MOST_PIXELS = 16_000_000;

/** The pixels a canvas has to one of its picture's: `finest`, unless that is more than 16 million in all. */
export const pictureScale = ({ width, height }: Pick<Painted, 'width' | 'height'>, finest: number): number =>
    Math.min(finest, Math.max(1, Math.sqrt(MOST_PIXELS / Math.max(1, width * height))));

export interface PictureCanvases {
    /** Paints `canvas` as finely as the screen shows it, and keeps how. */
    readonly show: (canvas: HTMLCanvasElement, painted: Painted) => void;
    /** Paints those with a pattern again, on the pages `pages` gives, once the page has come to rest at another size. */
    readonly sharpen: (pages: () => readonly HTMLElement[]) => void;
    /** Puts in the printed `copy` of `original` its pictures, painted finer: a copied canvas is blank. */
    readonly print: (original: Element, copy: Element) => void;
}

/** The pictures of a page enlarged `zoom()` times. */
export const pictureCanvases = (zoom: () => number): PictureCanvases => {
    const known = new WeakMap<HTMLCanvasElement, Painted>();
    let drawnFor = 1;
    let waiting: ReturnType<typeof setTimeout> | undefined;
    const paint = (canvas: HTMLCanvasElement, painted: Painted, finest: number): void => {
        const scale = pictureScale(painted, finest);
        canvas.width = Math.max(1, Math.round(painted.width * scale));
        canvas.height = Math.max(1, Math.round(painted.height * scale));
        const context = canvas.getContext('2d');
        if (!context) return;
        context.setTransform(scale, 0, 0, scale, 0, 0);
        painted.paint(context);
    };
    const show = (canvas: HTMLCanvasElement, painted: Painted): void => {
        paint(canvas, painted, (window.devicePixelRatio || 1) * (painted.patterned ? zoom() : 1));
        known.set(canvas, painted);
    };
    return {
        show,
        sharpen: (pages) => {
            clearTimeout(waiting);
            if (zoom() === drawnFor) return;
            waiting = setTimeout(() => {
                drawnFor = zoom();
                for (const page of pages()) {
                    for (const canvas of page.querySelectorAll<HTMLCanvasElement>(PICTURES)) {
                        const painted = known.get(canvas);
                        if (painted?.patterned) show(canvas, painted);
                    }
                }
            }, 120);
        },
        print: (original, copy) => {
            const blanks = copy.querySelectorAll<HTMLCanvasElement>(PICTURES);
            original.querySelectorAll<HTMLCanvasElement>(PICTURES).forEach((canvas, index) => {
                const fine = document.createElement('canvas');
                fine.className = canvas.className;
                fine.style.cssText = canvas.style.cssText;
                const painted = known.get(canvas);
                // Three times over, six with a pattern, whose dots and lines are fine.
                if (painted) paint(fine, painted, painted.patterned ? 6 : 3);
                else {
                    [fine.width, fine.height] = [canvas.width, canvas.height];
                    fine.getContext('2d')?.drawImage(canvas, 0, 0);
                }
                blanks[index]?.replaceWith(fine);
            });
        }
    };
};
