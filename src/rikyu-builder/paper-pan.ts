// The paper moved by a drag (SPECIFICATION.md, The app): on a phone over the
// empty canvas, and on any screen by a finger over a shape not chosen, the
// page goes freely under it, across and down at once, as a hand moves paper,
// and a flick lets it glide on. A press held still first is a long press,
// which draws a box instead.

export interface PanHost {
    /** What scrolls across. */
    readonly across: HTMLElement;
    /** What scrolls down. */
    readonly down: () => HTMLElement;
    /** Whether the press has become a long one, which moves no paper. */
    readonly held: () => boolean;
    /** How far, in pixels, a press goes before it moves the paper. */
    readonly after: number;
}

export interface PaperPan {
    /** Moves the paper with the press `event` until it is let go. */
    readonly start: (event: PointerEvent) => void;
    /** Stops a glide, as the next press does. */
    readonly stop: () => void;
}

export const paperPan = ({ across, down, held, after }: PanHost): PaperPan => {
    /** The paper still gliding after a flick. */
    let glide = 0;
    const start = (event: PointerEvent): void => {
        let lastX = event.clientX;
        let lastY = event.clientY;
        let lastAt = event.timeStamp;
        let speedX = 0;
        let speedY = 0;
        let moving = false;
        const tall = down();
        const move = (moved: PointerEvent): void => {
            if (moved.pointerId !== event.pointerId || held()) return;
            if (!moving && Math.hypot(moved.clientX - event.clientX, moved.clientY - event.clientY) < after) return;
            moving = true;
            const dx = moved.clientX - lastX;
            const dy = moved.clientY - lastY;
            const dt = Math.max(1, moved.timeStamp - lastAt);
            across.scrollLeft -= dx;
            tall.scrollTop -= dy;
            speedX = 0.8 * (dx / dt) + 0.2 * speedX;
            speedY = 0.8 * (dy / dt) + 0.2 * speedY;
            lastX = moved.clientX;
            lastY = moved.clientY;
            lastAt = moved.timeStamp;
        };
        const end = (ended: PointerEvent): void => {
            if (ended.pointerId !== event.pointerId) return;
            window.removeEventListener('pointermove', move);
            window.removeEventListener('pointerup', end);
            window.removeEventListener('pointercancel', end);
            // A drag that stopped before it was let go does not glide, nor one a second finger turned into a pinch.
            if (!moving || held() || ended.type === 'pointercancel' || ended.timeStamp - lastAt > 80) return;
            let frameAt = performance.now();
            const step = (now: number): void => {
                const dt = now - frameAt;
                frameAt = now;
                across.scrollLeft -= speedX * dt;
                tall.scrollTop -= speedY * dt;
                const fade = Math.pow(0.995, dt);
                speedX *= fade;
                speedY *= fade;
                glide = Math.hypot(speedX, speedY) > 0.02 ? requestAnimationFrame(step) : 0;
            };
            glide = requestAnimationFrame(step);
        };
        window.addEventListener('pointermove', move);
        window.addEventListener('pointerup', end);
        window.addEventListener('pointercancel', end);
    };
    return {
        start,
        stop: () => {
            cancelAnimationFrame(glide);
            glide = 0;
        }
    };
};
