/** A box to place: its size, and — when the `layout` block of the text gives it — where it must stay. */
export interface LayoutBox {
  readonly id: string;
  readonly width: number;
  readonly height: number;
}

/** A link between two boxes of the same level. */
export interface LayoutLink {
  readonly id: string;
  readonly from: string;
  readonly to: string;
}

/** A point of the canvas, in pixels. */
export interface LayoutPoint {
  readonly x: number;
  readonly y: number;
}

/** Where a level was placed: the top-left corner of each box, the bends of each link, and its size. */
export interface LevelLayout {
  readonly boxes: ReadonlyMap<string, LayoutPoint>;
  readonly links: ReadonlyMap<string, readonly LayoutPoint[]>;
  readonly width: number;
  readonly height: number;
}

/**
 * The layout of one level of a graph (plan 36, B-06; ADR-029): boxes and links in, positions and
 * bends out — the top, or the inside of one group. Deterministic: the same level in the same order
 * gives the same answer. The groups are placed by the caller, one level at a time, each as a box the
 * size of what it holds (D-02).
 *
 * @throws {Error} the library could not place the level — the caller falls back to a grid
 */
export interface GraphLayout {
  layout(
    boxes: readonly LayoutBox[],
    links: readonly LayoutLink[],
    direction?: LayoutDirection,
  ): LevelLayout;
}

/** Which way a drawing flows (plan 40, D-05): `down`, the default, or `right`. */
export type LayoutDirection = 'down' | 'right';
