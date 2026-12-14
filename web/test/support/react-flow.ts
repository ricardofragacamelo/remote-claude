import { vi } from 'vitest';

/**
 * What React Flow measures in a browser, stood in for jsdom — which lays nothing out (plan 36, B-09):
 * an observer of sizes that reports at once, the size of an element read from its own style, and
 * the matrix of the viewport's transform. With them the nodes are measured and the edges drawn.
 *
 * @returns the way to put the page back as it was
 */
export function reactFlowPage(): () => void {
  class ReportingResize {
    constructor(private readonly callback: ResizeObserverCallback) {}
    observe(target: Element): void {
      this.callback(
        [{ target } as unknown as ResizeObserverEntry],
        this as unknown as ResizeObserver,
      );
    }
    unobserve(): void {}
    disconnect(): void {}
  }
  class Matrix {
    m22: number;
    constructor(transform?: string) {
      const scale = /scale\(([-\d.]+)/.exec(transform ?? '');
      this.m22 = scale === null ? 1 : Number(scale[1]);
    }
  }
  vi.stubGlobal('ResizeObserver', ReportingResize);
  vi.stubGlobal('DOMMatrixReadOnly', Matrix);
  const width = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'offsetWidth');
  const height = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'offsetHeight');
  Object.defineProperties(HTMLElement.prototype, {
    offsetWidth: {
      configurable: true,
      get(this: HTMLElement) {
        return Number.parseFloat(this.style.width) || 1;
      },
    },
    offsetHeight: {
      configurable: true,
      get(this: HTMLElement) {
        return Number.parseFloat(this.style.height) || 1;
      },
    },
  });
  return () => {
    vi.unstubAllGlobals();
    if (width !== undefined) Object.defineProperty(HTMLElement.prototype, 'offsetWidth', width);
    if (height !== undefined) Object.defineProperty(HTMLElement.prototype, 'offsetHeight', height);
  };
}
