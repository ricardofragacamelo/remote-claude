import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen } from '@testing-library/react';

import {
  Attachment,
  AttachmentsView,
  LinkAttachment,
  ToolRow,
  UnknownAttachment,
} from '@/features/session/components/conversation/ToolRow';
import type { TimelineContext } from '@/features/session/components/conversation/timeline-context';
import type { ToolAttachment, ToolExecution } from '@/features/session/types/live-session';
import { render, translator } from '../../../../../support/render';

const t = translator('en');

afterEach(() => {
  vi.restoreAllMocks();
});

/** The media and the links a tool's result carried besides its text — plan 27, F6 · B-22. */
describe('tool attachments — plan 27, F6 · B-22', () => {
  it('draws an image attachment through the ImageMarker', () => {
    render(
      <Attachment
        attachment={{ kind: 'image', blockId: 'm1:0:0', mediaType: 'image/png', size: 12 }}
        conversation={null}
      />,
    );

    expect(screen.getByText(/Attached image/)).toBeInTheDocument();
  });

  it('a link with a title names it; the title is text, not yet a link', () => {
    render(
      <LinkAttachment
        attachment={{ kind: 'link', uri: 'https://example.com', title: 'Example' }}
      />,
    );

    expect(screen.getByText('Example')).toBeInTheDocument();
  });

  it('a safe scheme is clickable, and asks for confirmation before it opens', () => {
    render(
      <LinkAttachment
        attachment={{ kind: 'link', uri: 'https://example.com', title: 'Example' }}
      />,
    );

    fireEvent.click(screen.getByText('Example'));

    expect(screen.getByText(t('sessions.toolRow.linkConfirmTitle'))).toBeInTheDocument();
    expect(screen.getAllByText('https://example.com').length).toBeGreaterThan(0);

    fireEvent.click(screen.getByText(t('sessions.toolRow.linkConfirmCancel')));
    expect(screen.queryByText(t('sessions.toolRow.linkConfirmTitle'))).not.toBeInTheDocument();
  });

  it('opens a confirmed link in a new tab that cannot reach back to this one, and closes the question', () => {
    const open = vi.spyOn(window, 'open').mockReturnValue(null);
    render(
      <LinkAttachment
        attachment={{ kind: 'link', uri: 'https://example.com', title: 'Example' }}
      />,
    );

    fireEvent.click(screen.getByText('Example'));
    fireEvent.click(screen.getByText(t('sessions.toolRow.linkConfirmOpen')));

    expect(open).toHaveBeenCalledWith('https://example.com', '_blank', 'noopener,noreferrer');
    expect(screen.queryByText(t('sessions.toolRow.linkConfirmTitle'))).not.toBeInTheDocument();
  });

  it('opens nothing when the question is dismissed with Escape', () => {
    const open = vi.spyOn(window, 'open').mockReturnValue(null);
    render(
      <LinkAttachment
        attachment={{ kind: 'link', uri: 'https://example.com', title: 'Example' }}
      />,
    );

    fireEvent.click(screen.getByText('Example'));
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' });

    expect(screen.queryByText(t('sessions.toolRow.linkConfirmTitle'))).not.toBeInTheDocument();
    expect(open).not.toHaveBeenCalled();
  });

  it('an unsafe scheme (javascript:) is text only, never clickable', () => {
    render(
      <LinkAttachment
        attachment={{ kind: 'link', uri: 'javascript:alert(1)', title: 'Click me' }}
      />,
    );

    expect(screen.getByText('Click me')).toBeInTheDocument();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('a link with no uri at all is just its title, as text', () => {
    render(<LinkAttachment attachment={{ kind: 'link', title: 'Just a name' }} />);

    expect(screen.getByText('Just a name')).toBeInTheDocument();
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('a link with neither uri nor title falls back to the generic label', () => {
    render(<LinkAttachment attachment={{ kind: 'link' }} />);

    expect(screen.getByText(t('sessions.toolRow.attachmentLink'))).toBeInTheDocument();
  });

  it('an unknown attachment reads generically, with its own type', () => {
    render(<UnknownAttachment attachment={{ kind: 'unknown', type: 'resource' }} />);

    expect(
      screen.getByText(t('sessions.message.unknownBlock', { blockType: 'resource' })),
    ).toBeInTheDocument();
  });

  it('draws every attachment of a list, each by its own kind', () => {
    const attachments: readonly ToolAttachment[] = [
      { kind: 'link', uri: 'https://example.com', title: 'Example' },
      { kind: 'unknown', type: 'resource' },
    ];

    render(<AttachmentsView attachments={attachments} conversation={null} />);

    expect(screen.getByText('Example')).toBeInTheDocument();
    expect(
      screen.getByText(t('sessions.message.unknownBlock', { blockType: 'resource' })),
    ).toBeInTheDocument();
  });

  it('an unknown attachment with no type of its own still reads generically', () => {
    render(<UnknownAttachment attachment={{ kind: 'unknown' }} />);

    expect(
      screen.getByText(t('sessions.message.unknownBlock', { blockType: '' })),
    ).toBeInTheDocument();
  });

  it('an image attachment that says nothing of itself is still an image', () => {
    render(<Attachment attachment={{ kind: 'image' }} conversation={null} />);

    expect(screen.getByText(/Attached image/)).toBeInTheDocument();
  });
});

/** A finished call with no command line, as the timeline holds it. */
function aTool(overrides: Partial<ToolExecution>): ToolExecution {
  return {
    toolUseId: 'u1',
    kind: 'search',
    label: { messageKey: 'sessions.tool.generic', params: {} },
    subject: {},
    changes: [],
    origin: { engine: 'agent-x', native: 'find' },
    rawInput: {},
    status: 'succeeded',
    elapsed: null,
    summary: 'found 2',
    parentToolUseId: null,
    ...overrides,
  };
}

const CONTEXT: TimelineContext = {
  folder: '/srv/app',
  sessionId: null,
  reference: null,
  conversation: { messages: [], tools: [], timeline: [], turns: [] },
  current: null,
};

/** The row, unfolded — what its details draw. */
function unfolded(tool: ToolExecution): void {
  render(<ToolRow tool={tool} context={CONTEXT} />);
  const line = screen.getAllByRole('button')[0];
  if (line === undefined) throw new Error('the row has no line to unfold');
  fireEvent.click(line);
}

describe('the details of a tool row, at their edges', () => {
  it('says a refusal with no reason given, rather than an output', () => {
    unfolded(aTool({ status: 'denied', summary: null }));

    expect(screen.getByText(t('sessions.toolRow.denied', { reason: '' }).trim())).toBeVisible();
  });

  it('draws no attachments for a result that carried an empty list of them', () => {
    unfolded(aTool({ attachments: [] }));

    expect(screen.getByText('found 2')).toBeVisible();
    expect(screen.queryByText(t('sessions.toolRow.attachmentLink'))).toBeNull();
  });

  it('draws the attachments a result carried, under what it said', () => {
    unfolded(aTool({ attachments: [{ kind: 'link' }] }));

    expect(screen.getByText(t('sessions.toolRow.attachmentLink'))).toBeVisible();
  });
});
