// A design as text, for the AI interviewer. It can't see a drawing, but it can read what is connected with what.
import { DESIGN_STEPS, type DesignAnswer, type DesignStep } from './questions.js';

export const DESIGN_STEP_NAMES: Record<DesignStep, string> = {
    requirements: 'Requirements', estimates: 'Estimates', api: 'API', data: 'Data', drawing: 'Drawing', deepDives: 'Deep dives', tradeOffs: 'Trade-offs'
};

/** What is used here of a shape of Excalidraw. The drawing comes from a browser, so anything can be missing. */
type Shape = {
    id?: unknown; type?: unknown; text?: unknown; isDeleted?: unknown; containerId?: unknown;
    startBinding?: { elementId?: unknown } | null; endBinding?: { elementId?: unknown } | null;
};
const LINES = ['arrow', 'line'];
const MAX_LINES = 150;
const oneLine = (text: unknown) => typeof text === 'string' ? text.replace(/\s+/g, ' ').trim().slice(0, 200) : '';

/** The names of the boxes, the arrows between them, and other notes. */
export function drawingToText(drawing: string): string {
    let shapes: Shape[];
    try {
        const parsed: unknown = JSON.parse(drawing);
        shapes = Array.isArray(parsed) ? parsed.filter(shape => shape !== null && typeof shape === 'object' && !shape.isDeleted) : [];
    } catch {
        return '';
    }
    const texts = new Map(shapes.filter(({ type, containerId }) => type === 'text' && typeof containerId === 'string').map(({ containerId, text }) => [containerId, oneLine(text)]));
    const nameOf = (id: unknown) => {
        const shape = shapes.find(shape => shape.id === id);
        return (shape?.type === 'text' ? oneLine(shape.text) : texts.get(id)) || 'a shape without a name';
    };
    const isBound = ({ startBinding, endBinding }: Shape) => Boolean(startBinding?.elementId && endBinding?.elementId);
    const arrows = shapes.filter(shape => LINES.includes(shape.type as string) && isBound(shape));
    const connected = new Set(arrows.flatMap(({ startBinding, endBinding }) => [startBinding!.elementId, endBinding!.elementId]));
    const boxes = shapes.filter(({ id, type }) => !LINES.includes(type as string) && texts.get(id)).map(({ id }) => texts.get(id)!);
    const notes = shapes.filter(({ id, type, containerId }) => type === 'text' && typeof containerId !== 'string' && !connected.has(id)).map(({ text }) => oneLine(text)).filter(Boolean);
    return [
        ...(boxes.length > 0 ? [`Boxes: ${boxes.join(', ')}`] : []),
        ...arrows.map(({ id, startBinding, endBinding }) => `${nameOf(startBinding!.elementId)} -> ${nameOf(endBinding!.elementId)}${texts.get(id) ? ` (${texts.get(id)})` : ''}`),
        ...notes.map(text => `Note: ${text}`)
    ].slice(0, MAX_LINES).join('\n');
}

/** Only has the steps with something in them. */
export function designToText({ texts, estimates, drawing }: DesignAnswer, asked: { text: string; unit: string }[] = []): string {
    const parts: Record<DesignStep, string | undefined> = {
        requirements: texts.requirements, api: texts.api, data: texts.data, deepDives: texts.deepDives, tradeOffs: texts.tradeOffs,
        estimates: estimates.flatMap((value, i) => value === null ? [] : [`${asked[i]?.text ?? `Estimate ${i + 1}`} ${value} ${asked[i]?.unit ?? ''}`.trim()]).join('\n'),
        drawing: drawing && drawingToText(drawing)
    };
    return DESIGN_STEPS.filter(step => parts[step]?.trim()).map(step => `${DESIGN_STEP_NAMES[step]}:\n${parts[step]!.trim()}`).join('\n\n');
}
