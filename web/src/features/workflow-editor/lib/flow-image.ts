import type { WorkflowGraphNode } from '@remote-claude/contracts';

import { categoryOf } from '@/features/workflow-flow';
import type { ImageLook } from './graph-svg';

/** The scale a PNG of the drawing is made at — crisp on a dense screen (plan 40, D-13). */
export const PNG_SCALE = 2;

/** A colour of the theme in use, read from its variable — [fallback] where the page has none. */
function themeColour(name: string, fallback: string): string {
  const value = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return value === '' ? fallback : value;
}

/** The look of an image of the drawing: the colours of the theme in use, the words of each kind. */
export function imageLook(kind: (node: WorkflowGraphNode) => string): ImageLook {
  return {
    background: themeColour('--card', '#ffffff'),
    foreground: themeColour('--card-foreground', '#111111'),
    muted: themeColour('--muted-foreground', '#666666'),
    border: themeColour('--border', '#d4d4d4'),
    note: themeColour('--muted', '#f4f4f5'),
    category: (node) => themeColour(`--flow-${categoryOf(node.kind)}`, '#888888'),
    kind,
  };
}

/** [svg] drawn on a canvas at [scale], as a PNG — rejected when the browser cannot draw it. */
export function svgToPng(
  svg: string,
  width: number,
  height: number,
  scale = PNG_SCALE,
): Promise<Blob> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(width * scale);
      canvas.height = Math.round(height * scale);
      const context = canvas.getContext('2d');
      if (context === null) {
        reject(new Error('no 2d context'));
        return;
      }
      context.scale(scale, scale);
      context.drawImage(image, 0, 0);
      canvas.toBlob((blob) => {
        if (blob === null) {
          reject(new Error('no image'));
        } else {
          resolve(blob);
        }
      }, 'image/png');
    };
    image.onerror = () => {
      reject(new Error('the image did not load'));
    };
    image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  });
}

/** The size an SVG of the drawing says it is. */
export function svgSize(svg: string): { readonly width: number; readonly height: number } {
  const width = /width="(\d+)"/.exec(svg)?.[1];
  const height = /height="(\d+)"/.exec(svg)?.[1];
  return { width: Number(width ?? 0), height: Number(height ?? 0) };
}

/** The name of an image of [workflow] at [version] — what the person can find it by (D-13). */
export function imageName(workflow: string, version: number, ext: 'svg' | 'png'): string {
  const base = workflow.replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-+|-+$/g, '') || 'workflow';
  return `${base}-v${String(version)}.${ext}`;
}
