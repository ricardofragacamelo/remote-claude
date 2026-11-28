import { afterEach, describe, expect, it } from 'vitest';

import {
  deviceRowId,
  listInFocus,
  openerInFocus,
  rowInFocus,
} from '@/features/devices/lib/device-focus';

/** A list with one row, its name button, its checkbox and another button — and a button outside. */
function page(): void {
  document.body.innerHTML = `
    <table data-device-list><tbody>
      <tr id="${deviceRowId('dev_1')}">
        <td><input type="checkbox" id="box"></td>
        <td><button id="name" data-device-open>Pixel</button></td>
        <td><button id="menu">More</button></td>
      </tr>
    </tbody></table>
    <button id="outside">Outside</button>`;
}

/** Focuses the element of `id`. */
function focus(id: string): void {
  (document.getElementById(id) as HTMLElement).focus();
}

describe('the row in focus — plan 17, B-23', () => {
  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('reads the device of the row the focus is in', () => {
    page();
    focus('menu');

    expect(rowInFocus()).toBe('dev_1');
    expect(listInFocus()).toBe(true);
    expect(openerInFocus()).toBe(false);
  });

  it('opens from the name and from the checkbox', () => {
    page();
    focus('name');
    expect(openerInFocus()).toBe(true);
    focus('box');
    expect(openerInFocus()).toBe(true);
  });

  it('is nothing outside the list', () => {
    page();
    focus('outside');

    expect(rowInFocus()).toBeNull();
    expect(listInFocus()).toBe(false);
    expect(openerInFocus()).toBe(false);
  });
});
