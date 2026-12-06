import { afterEach, describe, expect, it, vi } from 'vitest';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { RuleComparison } from '@/features/audit/components/RuleComparison';
import { api } from '@/shared/api/api';
import { AppError } from '@/shared/api/errors';
import { aRecordedInvocation, aStep } from '../../../support/audit-trail';
import { render, translator } from '../../../support/render';

const t = translator('en');

const RULE = {
  id: 'rule_1',
  scope: 'always',
  kind: 'shell',
  pattern: 'shell(pnpm test:*)',
  engine: null,
  disabled: null,
  decision: 'allow',
  projectPath: null,
  grantedBy: 'auth|42',
  grantedAt: '2026-09-20T10:00:00.000Z',
  expiresAt: '2026-12-19T10:00:00.000Z',
  status: 'active',
  revokedAt: null,
  etag: '"etag-1"',
  expiryCeiling: '2027-09-20T10:00:00.000Z',
  reach: { kind: 'shell', form: 'prefix', content: 'pnpm test', excludesCompound: true },
};

const byRule = aRecordedInvocation({
  decision: {
    state: 'allowed',
    auto: true,
    ruleId: 'rule_1',
    scope: 'always',
    resolvedFrom: null,
    deviceId: null,
    at: '2026-12-05T10:00:01.000Z',
  },
});

function mount(
  invocation = byRule,
  decided = aStep({ step: 'allowed', auto: true, ruleId: 'rule_1' }),
) {
  render(<RuleComparison invocation={invocation} decided={decided} />);
}

/** The rule that answered, beside the call — plan 14, B-29. */
describe('comparing with the rule that answered', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('shows the pattern as written and why it answered, in the words of the reach — S-124', async () => {
    vi.spyOn(api, 'get').mockResolvedValue(RULE);
    mount();

    expect(await screen.findByText('shell(pnpm test:*)')).toBeVisible();
    expect(screen.getByText(/The rule answered because it reaches this call/)).toHaveTextContent(
      'pnpm test',
    );
  });

  it('a rule the migration switched off shows its old pattern and why, never a matched part — S-152', async () => {
    vi.spyOn(api, 'get').mockResolvedValue({
      ...RULE,
      status: 'disabled',
      reach: null,
      legacyPattern: 'Bash(pnpm test:*)',
      disabledReason: { messageKey: 'audit.rule.noReach', params: {} },
    });
    mount();

    expect(await screen.findByText('Bash(pnpm test:*)')).toBeVisible();
    expect(screen.getByText(t('audit.rule.noReach'))).toBeVisible();
  });

  it('a rule with no reach and no reason says it cannot describe it', async () => {
    vi.spyOn(api, 'get').mockResolvedValue({ ...RULE, reach: null });
    mount();

    expect(await screen.findByText(t('audit.rule.noReach'))).toBeVisible();
  });

  it('a rule that does not exist says so, with the way to try again — S-126', async () => {
    const get = vi
      .spyOn(api, 'get')
      .mockRejectedValue(
        new AppError('PERMISSION_RULE_NOT_FOUND', 'permission.error.ruleNotFound', 't'),
      );
    mount();

    await userEvent.click(await screen.findByRole('button', { name: t('common.action.retry') }));

    expect(screen.getAllByText(t('permission.error.ruleNotFound')).length).toBeGreaterThan(0);
    expect(get).toHaveBeenCalledTimes(2);
  });

  it('a rule of the session was never written: no comparison, and why — S-125', () => {
    const bySession = aRecordedInvocation({
      decision: { ...byRule.decision, ruleId: null, scope: 'session' },
    });
    mount(bySession, aStep({ step: 'allowed', auto: true, scope: 'session' }));

    expect(screen.getByText(t('audit.rule.sessionRule'))).toBeVisible();
  });

  it('a decision no rule took has nothing to compare', () => {
    const { container } = render(
      <RuleComparison invocation={aRecordedInvocation()} decided={undefined} />,
    );
    expect(container).toBeEmptyDOMElement();
  });
});
