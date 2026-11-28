/** One item the queue can count the bytes of. */
export interface Sized {
  readonly seq: number;
  readonly bytes: number;
}

/** How far the front may drift before the array is compacted. */
const COMPACT_AFTER = 1_024;

/**
 * A first-in, first-out queue of lines in sequence order, with constant-time push, shift and
 * access by position — `Array.prototype.shift` is linear, and the buffer shifts on every line once
 * it is full (plan 18, R-03).
 */
export class LineQueue<T extends Sized> {
  private items: (T | undefined)[] = [];
  private start = 0;
  private total = 0;

  get length(): number {
    return this.items.length - this.start;
  }

  get bytes(): number {
    return this.total;
  }

  /** The oldest item, or `undefined` when empty. */
  get first(): T | undefined {
    return this.items[this.start];
  }

  /** The newest item, or `undefined` when empty. */
  get last(): T | undefined {
    return this.length === 0 ? undefined : this.items[this.items.length - 1];
  }

  /** The item at `index` from the oldest. */
  at(index: number): T | undefined {
    return index < 0 || index >= this.length ? undefined : this.items[this.start + index];
  }

  push(item: T): void {
    this.items.push(item);
    this.total += item.bytes;
  }

  /** Takes the oldest item out. */
  shift(): T | undefined {
    const item = this.items[this.start];

    if (item === undefined) {
      return undefined;
    }

    this.items[this.start] = undefined;
    this.start += 1;
    this.total -= item.bytes;
    this.compact();
    return item;
  }

  /** The position of the first item with a sequence greater than `seq` — `length` when none is. */
  firstAfter(seq: number): number {
    let low = 0;
    let high = this.length;

    while (low < high) {
      const middle = (low + high) >>> 1;
      if ((this.at(middle)?.seq ?? Infinity) > seq) {
        high = middle;
      } else {
        low = middle + 1;
      }
    }

    return low;
  }

  private compact(): void {
    if (this.start >= COMPACT_AFTER && this.start * 2 >= this.items.length) {
      this.items = this.items.slice(this.start);
      this.start = 0;
    }
  }
}
