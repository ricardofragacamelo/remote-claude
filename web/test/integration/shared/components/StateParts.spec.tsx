import { act, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Clock, Eye } from 'lucide-react';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';

import { AccordionSection } from '@/shared/components/AccordionSection';
import { Badge } from '@/shared/components/Badge';
import { Callout } from '@/shared/components/Callout';
import { InfoTip } from '@/shared/components/InfoTip';
import { render } from '../../../support/render';

const ASIDE = 'aside';
const BODY = 'body';
const FIX = 'Fix';
const MEANING = 'What it means';

function Accordion({ summary }: { readonly summary?: string }): React.JSX.Element {
  const [open, setOpen] = useState(false);
  return (
    <AccordionSection
      open={open}
      onToggle={() => {
        setOpen((now) => !now);
      }}
      title="Group"
      {...(summary === undefined ? {} : { summary })}
      aside={<span>{ASIDE}</span>}
    >
      <p>{BODY}</p>
    </AccordionSection>
  );
}

describe('the parts a screen says its states with — web/03', () => {
  it('opens a group by its button, rendering the body only open, with or without a summary', async () => {
    const user = userEvent.setup();
    const { unmount } = render(<Accordion />);
    const toggle = screen.getByRole('button', { name: 'Group' });

    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByText('body')).toBeNull();
    expect(screen.getByText('aside')).toBeVisible();

    await user.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    expect(document.getElementById(toggle.getAttribute('aria-controls') ?? '')).toHaveTextContent(
      'body',
    );
    unmount();

    render(<Accordion summary="what it is for" />);
    expect(screen.getByRole('button', { name: /^Group/ })).toHaveTextContent('what it is for');
  });

  it('names a state with or without an icon', () => {
    render(
      <>
        <Badge label="plain" />
        <Badge label="waiting" icon={Clock} tone="warning" className="extra" />
      </>,
    );
    expect(screen.getByText('plain').querySelector('svg')).toBeNull();
    expect(screen.getByText('waiting').querySelector('svg')).not.toBeNull();
  });

  it('says a state of the screen with its title alone, or with a text and an action', () => {
    render(
      <>
        <Callout icon={Eye} title="Only a title" />
        <Callout
          icon={Eye}
          title="Everything"
          tone="destructive"
          action={<button type="button">{FIX}</button>}
        >
          {MEANING}
        </Callout>
      </>,
    );
    const [alone, full] = screen.getAllByRole('status');
    expect(alone).toHaveTextContent(/^Only a title$/);
    expect(full).toHaveTextContent('What it means');
    expect(screen.getByRole('button', { name: 'Fix' })).toBeVisible();
  });

  it('opens a tip with headed sections by the focus, and closes it with Esc', async () => {
    const user = userEvent.setup();
    render(<InfoTip label="About it" sections={[{ heading: 'What', body: 'the body' }]} />);
    const about = screen.getByRole('button', { name: 'About it' });

    act(() => {
      about.focus();
    });
    const tip = await screen.findByRole('tooltip');
    expect(tip).toHaveTextContent('What');
    expect(tip).toHaveTextContent('the body');

    await user.keyboard('{Escape}');
    await waitFor(() => {
      expect(screen.queryByRole('tooltip')).toBeNull();
    });
  });
});
