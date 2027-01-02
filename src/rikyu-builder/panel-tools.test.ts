// RB-VER-015-D (docs/quality/TRACEABILITY_MATRIX.md)

import { describe, expect, it } from 'vitest';
import type { CanvasTools } from './workspace';
import type { MenuEntry } from './popup-menu';
import { languageChoices, laySections, type Face } from './panel-tools';

const run = (): void => {};
const canvas: MenuEntry[] = [
    { label: 'Select ✓', run },
    { label: 'Draw', run },
    'separator',
    { label: 'Turn Sheet1 over', run },
    { label: 'Show names ✓', run },
    { label: 'Show grid', run },
    { label: 'Bind on the right', run },
    { label: 'Ops mode', run },
    { label: 'Menu language', side: [{ label: 'English', run }] },
    'separator',
    { label: 'Undo', run },
    { label: 'Redo', disabled: true, run }
];
/** Each section of the face with its buttons' labels; those nothing offers are in brackets. */
const laid = (tools: CanvasTools, face: Face): Record<string, string[]> =>
    Object.fromEntries(laySections(tools, face).map(({ name, items }) => [name, items.map(({ label, item }) => (item ? label : `(${label})`))]));

describe('the panel\'s two faces', () => {
    it('keeps what is done to shapes on the brush and what the sheets are set to on the paper', () => {
        const tools: CanvasTools = { state: 'dev', canvas, chosen: null };
        expect(Object.keys(laid(tools, 'brush'))).toEqual(['By hand', 'Form', 'Lines', 'Paint', 'Letters', 'Arrange', 'Gather', 'Copy and delete', 'Bring to life']);
        expect(laid(tools, 'paper')).toEqual({
            Underlay: ['Show grid', 'Show names', '(Perspective)'],
            Pages: ['Turn sheet over', 'Bind on the right'],
            Use: ['Ops mode'],
            History: ['Undo', 'Redo']
        });
    });

    it('starts the brush with Select and Draw', () => {
        expect(laid({ state: 'dev', canvas, chosen: null }, 'brush')['By hand']!.slice(0, 2)).toEqual(['Select', 'Draw']);
    });

    it('keeps every slot in the dev mode, greyed where nothing chosen offers it', () => {
        expect(laid({ state: 'dev', canvas, chosen: null }, 'brush')['Copy and delete']).toEqual(['(Cut)', '(Copy)', '(Paste)', '(Delete)']);
    });

    it('makes and places symbols by one button, which says what either needs', () => {
        const symbol = (tools: CanvasTools) => {
            const found = laySections(tools, 'brush').flatMap(({ items }) => items).filter(({ label }) => label === 'Symbol');
            expect(found).toHaveLength(1);
            return found[0]!.item?.side;
        };
        const placing: MenuEntry[] = [...canvas, { label: 'Place a symbol', run }];
        expect(symbol({ state: 'dev', canvas: placing, chosen: null })).toMatchObject([{ label: 'Place a symbol' }, { label: 'Register as symbol…', disabled: true }]);
        const register = { label: 'Register as symbol…', run };
        expect(symbol({ state: 'dev', canvas: placing, chosen: [register] })).toEqual([{ label: 'Place a symbol', run }, register]);
    });

    it('leaves out, never greyed, what only some workbooks are offered', () => {
        const without = canvas.filter((each) => each === 'separator' || each.label !== 'Bind on the right');
        expect(laid({ state: 'dev', canvas: without, chosen: null }, 'paper').Pages).toEqual(['Turn sheet over']);
    });

    it('puts the chosen shapes\' items in their sections, and what has none under Bring to life', () => {
        const chosen: MenuEntry[] = [
            { label: 'Fill', side: () => document.createElement('div') },
            { label: 'Align shapes', side: [{ label: 'Left edges', run }, 'separator', { label: 'Top edges', run }] },
            { label: 'Put into waku', run },
            { label: 'Perspective', side: [{ label: 'None', run }] },
            { label: 'Effects', side: () => document.createElement('div') },
            { label: 'Start clock', run },
            { label: 'Delete 2 shapes', run }
        ];
        const tools: CanvasTools = { state: 'dev', canvas, chosen };
        const offered = Object.fromEntries(Object.entries(laid(tools, 'brush')).map(([name, labels]) => [name, labels.filter((label) => !label.startsWith('('))]));
        expect(offered).toMatchObject({ Paint: ['Fill'], Arrange: ['Align shapes'], Gather: ['Put into'], 'Copy and delete': ['Delete'], 'Bring to life': ['Effects', 'Start clock'] });
        // Lines to draw by only help the hand, so they are the paper's, though a shape holds them.
        expect(laid(tools, 'paper')).toMatchObject({ Underlay: ['Show grid', 'Show names', 'Perspective'] });
    });

    it('shows only what is offered on a sheet\'s back', () => {
        const back: CanvasTools = { state: 'back', canvas: [{ label: 'Select', run }, { label: 'Turn back over', run }], chosen: null };
        expect(laid(back, 'brush')).toEqual({ 'By hand': ['Select'] });
        expect(laid(back, 'paper')).toEqual({ Pages: ['Turn sheet over'] });
    });

    it('leaves the menus\' language to the panel\'s heading, which offers the menus\' choices', () => {
        const tools: CanvasTools = { state: 'dev', canvas, chosen: null };
        for (const face of ['brush', 'paper'] as const) expect(Object.values(laid(tools, face)).flat()).not.toContain('Menu language');
        expect(languageChoices(tools)).toHaveLength(1);
    });

    it('lays out the empty tools the canvas offers before its first workbook, without stopping the start', () => {
        // The panel asks for the tools as the app is put together, before any sheet exists.
        const none: CanvasTools = { state: 'dev', canvas: [], chosen: null };
        expect(() => [laySections(none, 'brush'), laySections(none, 'paper')]).not.toThrow();
        expect(languageChoices(none)).toBeUndefined();
    });
});
