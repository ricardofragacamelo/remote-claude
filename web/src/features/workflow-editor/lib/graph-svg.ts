import type { WorkflowGraph, WorkflowGraphNode } from '@remote-claude/contracts';

/** The colours an image of the drawing is painted in — the theme's, read when it is made. */
export interface ImageLook {
  readonly background: string;
  readonly foreground: string;
  readonly muted: string;
  readonly border: string;
  readonly note: string;
  /** The colour of each category of step (plan 39, D-09). */
  category(node: WorkflowGraphNode): string;
  /** The words of a node's kind, in the person's language. */
  kind(node: WorkflowGraphNode): string;
}

/** The room around the drawing in the image. */
const MARGIN = 24;
/** The width of the band of a node's category. */
const STRIPE = 4;
/** How many lines of a note the image shows. */
const NOTE_LINES = 6;

/** [text] safe inside XML. */
function escaped(text: string): string {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

function nodeSvg(node: WorkflowGraphNode, look: ImageLook): string {
  const { x, y, width, height } = node.position;
  if (node.kind === 'group') {
    return `<rect x="${String(x)}" y="${String(y)}" width="${String(width)}" height="${String(height)}" rx="10" fill="none" stroke="${look.border}" stroke-dasharray="4 4"/><text x="${String(x + 12)}" y="${String(y + 22)}" fill="${look.muted}" font-size="12">${escaped(node.name)}</text>`;
  }
  const name = node.name === '' ? look.kind(node) : node.name;
  const kind = node.name === '' ? '' : look.kind(node);
  return [
    `<rect x="${String(x)}" y="${String(y)}" width="${String(width)}" height="${String(height)}" rx="6" fill="${look.background}" stroke="${look.border}"/>`,
    `<rect x="${String(x)}" y="${String(y)}" width="${String(STRIPE)}" height="${String(height)}" rx="2" fill="${look.category(node)}"/>`,
    `<text x="${String(x + 14)}" y="${String(y + height / 2 - (kind === '' ? -4 : 2))}" fill="${look.foreground}" font-size="13" font-weight="600">${escaped(name)}</text>`,
    kind === ''
      ? ''
      : `<text x="${String(x + 14)}" y="${String(y + height / 2 + 14)}" fill="${look.muted}" font-size="11">${escaped(kind)}</text>`,
  ].join('');
}

function edgeSvg(points: readonly { x: number; y: number }[], look: ImageLook): string {
  if (points.length < 2) {
    return '';
  }
  const path = points.map((point) => `${String(point.x)},${String(point.y)}`).join(' ');
  return `<polyline points="${path}" fill="none" stroke="${look.muted}" stroke-width="1.5" marker-end="url(#arrow)"/>`;
}

function noteSvg(note: NonNullable<WorkflowGraph['notes']>[number], look: ImageLook): string {
  const lines = note.text.split('\n').slice(0, NOTE_LINES);
  const text = lines
    .map(
      (line, index) =>
        `<tspan x="${String(note.x + 8)}" dy="${index === 0 ? '0' : '15'}">${escaped(line)}</tspan>`,
    )
    .join('');
  return `<rect x="${String(note.x)}" y="${String(note.y)}" width="200" height="110" rx="6" fill="${look.note}" stroke="${look.border}"/><text x="${String(note.x + 8)}" y="${String(note.y + 20)}" fill="${look.foreground}" font-size="12">${text}</text>`;
}

/**
 * The drawing of a workflow as an SVG of its own (plan 40, B-19; D-13): the boxes, the links and the
 * notes at the places the backend gave them, in the colours of the theme in use — no control, no
 * minimap, a solid background. Made from the graph, so no library is loaded for it.
 */
export function graphSvg(graph: WorkflowGraph, look: ImageLook): string {
  const notes = graph.notes ?? [];
  const width = Math.max(graph.width, ...notes.map((note) => note.x + 200)) + MARGIN * 2;
  const height = Math.max(graph.height, ...notes.map((note) => note.y + 110)) + MARGIN * 2;
  const shapes = [
    ...notes.map((note) => noteSvg(note, look)),
    ...graph.nodes.filter((node) => node.kind === 'group').map((node) => nodeSvg(node, look)),
    ...graph.edges.map((edge) => edgeSvg(edge.points, look)),
    ...graph.nodes.filter((node) => node.kind !== 'group').map((node) => nodeSvg(node, look)),
  ].join('');
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${String(width)}" height="${String(height)}" viewBox="${String(-MARGIN)} ${String(-MARGIN)} ${String(width)} ${String(height)}" font-family="system-ui, sans-serif">`,
    `<defs><marker id="arrow" viewBox="0 0 10 10" refX="10" refY="5" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" fill="${look.muted}"/></marker></defs>`,
    `<rect x="${String(-MARGIN)}" y="${String(-MARGIN)}" width="${String(width)}" height="${String(height)}" fill="${look.background}"/>`,
    shapes,
    '</svg>',
  ].join('');
}
