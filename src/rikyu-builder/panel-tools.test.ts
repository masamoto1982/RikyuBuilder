// RB-VER-015-D (docs/quality/TRACEABILITY_MATRIX.md)

import { describe, expect, it } from 'vitest';
import type { CanvasTools } from './workspace';
import type { MenuEntry } from './popup-menu';
import { laySections, spreadItems } from './panel-tools';

const run = (): void => {};
const canvas: MenuEntry[] = [
    { label: 'Draw a line', run },
    'separator',
    { label: 'Turn Sheet1 over', run },
    { label: 'Show names ✓', run },
    { label: 'Show grid', run },
    { label: 'Bind on the right', run },
    { label: 'Present', run },
    { label: 'Ops mode', run },
    'separator',
    { label: 'Undo', run },
    { label: 'Redo', disabled: true, run }
];

describe('the panel\'s back', () => {
    it('lays a short side menu of commands out item by item', () => {
        const order: MenuEntry = { label: 'Order', side: [{ label: 'Bring to front', run }, { label: 'Send to back', run }] };
        expect(spreadItems([order, ...canvas]).map((item) => item.label).slice(0, 3)).toEqual(['Bring to front', 'Send to back', 'Draw a line']);
    });

    it('keeps every slot in the dev mode, greyed where nothing chosen offers it', () => {
        const laid = laySections({ state: 'dev', canvas, chosen: null } satisfies CanvasTools);
        const edit = laid.find((section) => section.name === 'Edit')!;
        expect(edit.items.map((each) => each.label)).toEqual(['Undo', 'Redo', 'Cut', 'Copy', 'Paste', 'Duplicate', 'Delete']);
        expect(edit.items.find((each) => each.label === 'Cut')!.item).toBeNull();
        expect(laid.find((section) => section.name === 'Sheet')!.items.map((each) => each.label)).toEqual(['Turn sheet over', 'Show names', 'Show grid', 'Bind on the right', 'Present', 'Ops mode']);
    });

    it('leaves out, never greyed, what only some workbooks are offered', () => {
        const without = canvas.filter((each) => each === 'separator' || each.label !== 'Bind on the right');
        const sheet = laySections({ state: 'dev', canvas: without, chosen: null }).find((section) => section.name === 'Sheet')!;
        expect(sheet.items.map((each) => each.label)).toEqual(['Turn sheet over', 'Show names', 'Show grid', 'Present', 'Ops mode']);
    });

    it('puts the chosen shapes\' items in their sections, the rest under Shape', () => {
        const chosen: MenuEntry[] = [
            { label: 'Fill', side: () => document.createElement('div') },
            { label: 'Align shapes', side: [{ label: 'Left edges', run }, 'separator', { label: 'Top edges', run }] },
            { label: 'Effects', side: () => document.createElement('div') },
            { label: 'Delete 2 shapes', run }
        ];
        const laid = laySections({ state: 'dev', canvas, chosen });
        const items = (name: string): string[] => laid.find((section) => section.name === name)!.items.filter((each) => each.item).map((each) => each.label);
        expect(items('Arrange')).toEqual(['Left edges', 'Top edges']);
        expect(items('Style')).toEqual(['Fill']);
        expect(items('Shape')).toEqual(['Effects']);
        expect(items('Edit')).toContain('Delete');
    });

    it('shows only what is offered in the ops mode', () => {
        const laid = laySections({ state: 'ops', canvas: [{ label: 'Undo', run }, { label: 'Dev mode', run }], chosen: null });
        expect(laid.map((section) => [section.name, section.items.map((each) => each.label)])).toEqual([['Sheet', ['Dev mode']], ['Edit', ['Undo']]]);
    });
});

describe('the panel\'s back before a workbook shows', () => {
    it('lays out the empty tools the canvas offers before its first workbook, without stopping the start', () => {
        // The panel kept on its back asks for the tools as the app is put together, before any sheet exists.
        expect(() => laySections({ state: 'dev', canvas: [], chosen: null } satisfies CanvasTools)).not.toThrow();
    });
});
