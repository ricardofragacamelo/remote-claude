import { describe, expect, it } from 'vitest';
import { fireEvent, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { BuilderTranscript } from '@/features/workflow-editor/components/BuilderTranscript';
import { render } from '../../../support/render';

const WORK = 'work';
const OTHER = 'other';

/** Gives the scroller [element] the sizes jsdom does not compute. */
function sized(element: HTMLElement, height: number, view: number): void {
  Object.defineProperty(element, 'scrollHeight', { configurable: true, value: height });
  Object.defineProperty(element, 'clientHeight', { configurable: true, value: view });
}

describe('the conversation of the assistant, followed — its end kept in view', () => {
  it('starts at the end, offers the way back once scrolled up, and follows again from there', async () => {
    const user = userEvent.setup();
    const { container, rerender } = render(
      <BuilderTranscript conversationId="c1">
        <p>{WORK}</p>
      </BuilderTranscript>,
    );
    const scroller = container.querySelector<HTMLElement>('[data-builder-transcript]');
    expect(scroller).not.toBeNull();
    const element = scroller as HTMLElement;
    expect(screen.queryByRole('button', { name: 'Go to the latest' })).toBeNull();

    sized(element, 1000, 100);
    // The first scroll event is the echo of the move to the end the frame made itself.
    fireEvent.scroll(element);
    element.scrollTop = 200;
    fireEvent.scroll(element);
    const back = await screen.findByRole('button', { name: 'Go to the latest' });

    await user.click(back);
    expect(element.scrollTop).toBe(1000);
    expect(screen.queryByRole('button', { name: 'Go to the latest' })).toBeNull();

    // Another conversation starts at its own end.
    rerender(
      <BuilderTranscript conversationId="c2">
        <p>{OTHER}</p>
      </BuilderTranscript>,
    );
    expect(screen.queryByRole('button', { name: 'Go to the latest' })).toBeNull();
  });
});
