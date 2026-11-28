import { describe, expect, it } from 'vitest';
import { act, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { timelineStore } from '@/features/file-history/store/timeline.store';
import { FOLDER } from '../../../support/editor';
import { translator } from '../../../support/render';
import { ABOVE_THE_TIMELINE, renderTimeline, timelineToggle } from '../../../support/timeline';

const t = translator('en');

/** The line between the tree and the Timeline, once the section is open. */
function theHandle(): HTMLElement {
  return screen.getByRole('separator', { name: t('fileHistory.timeline.resize') });
}

// jsdom lays everything out at 0×0, so a click inside the group is a drag of the line to the panels:
// once the section is open, these specs work it from the keyboard, as a person can.
describe('the Timeline resized against the tree above it', () => {
  it('is only a header under the tree while closed — nothing to drag', () => {
    renderTimeline({}, { split: true });

    expect(screen.getByText(ABOVE_THE_TIMELINE)).toBeVisible();
    expect(timelineToggle()).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('separator')).toBeNull();
  });

  it('shares the height with the tree once open, split by a line that can be focused', async () => {
    const user = userEvent.setup();
    renderTimeline({}, { split: true });

    await user.click(timelineToggle());

    expect(screen.getByText(ABOVE_THE_TIMELINE)).toBeVisible();
    expect(screen.getByText(t('fileHistory.timeline.noFile'))).toBeVisible();
    const handle = theHandle();
    expect(handle).toHaveAttribute('aria-orientation', 'horizontal');

    handle.focus();
    expect(handle).toHaveFocus();
  });

  it('keeps the focus on the toggle across opening and closing — the section moves in and out of the split', async () => {
    const user = userEvent.setup();
    renderTimeline({}, { split: true });

    timelineToggle().focus();
    await user.keyboard('{Enter}');
    expect(timelineToggle()).toHaveAttribute('aria-expanded', 'true');
    expect(timelineToggle()).toHaveFocus();

    await user.keyboard('{Enter}');
    expect(timelineToggle()).toHaveAttribute('aria-expanded', 'false');
    expect(timelineToggle()).toHaveFocus();
    expect(screen.queryByRole('separator')).toBeNull();
    expect(screen.getByText(ABOVE_THE_TIMELINE)).toBeVisible();
  });

  it('takes the focus asked for once — mounting again does not steal it back', async () => {
    const user = userEvent.setup();
    renderTimeline({}, { split: true });

    await user.click(timelineToggle());
    expect(timelineStore(FOLDER).getState().focusPending).toBe(false);

    theHandle().focus();
    act(() => {
      timelineStore(FOLDER).getState().setMode('deleted');
    });
    expect(theHandle()).toHaveFocus();
  });

  it('opens at the split kept for the tab, not the default', async () => {
    const user = userEvent.setup();
    renderTimeline({}, { split: true });

    act(() => {
      timelineStore(FOLDER).getState().setLayout({ above: 30, timeline: 70 });
    });
    await user.click(timelineToggle());

    expect(theHandle()).toHaveAttribute('aria-valuenow', '30');
  });
});
