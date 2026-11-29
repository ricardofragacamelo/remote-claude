import { describe, expect, it, vi } from 'vitest';
import { screen } from '@testing-library/react';
import { axe } from 'jest-axe';

import { InstallMarketplacePluginDialog } from '@/engines/claude/settings/components/InstallMarketplacePluginDialog';
import { MarketplaceBrowser } from '@/engines/claude/settings/components/MarketplaceBrowser';
import type { InstallMarketplaceFlow } from '@/engines/claude/settings/hooks/useInstallMarketplaceFlow';
import type { MarketplaceCatalog } from '@/engines/claude/settings/hooks/useMarketplaceCatalog';
import type { MarketplaceCatalogEntry } from '@/engines/claude/settings/types/plugin';
import { AppError } from '@/shared/api/errors';
import { render, translator } from '../../../../support/render';

const en = translator('en');
const pt = translator('pt-BR');

const SHA = '0f487c9b1b98d8e62dfc80ee4d28b29f5471261f';

const LOCAL: MarketplaceCatalogEntry = {
  name: 'local-pack',
  description: 'Lives in the marketplace.',
  supported: true,
  sourceType: 'marketplace',
  repository: null,
  path: './plugins/local-pack',
  pin: null,
  unsupportedKind: null,
};

const EXTERNAL: MarketplaceCatalogEntry = {
  name: 'adobe-for-creativity',
  description: 'Edits images.',
  supported: true,
  sourceType: 'git',
  repository: 'https://github.com/adobe/skills.git',
  path: 'plugins/creative-cloud/adobe-for-creativity',
  pin: SHA,
  unsupportedKind: null,
};

function unsupported(name: string, kind: string): MarketplaceCatalogEntry {
  return {
    name,
    description: null,
    supported: false,
    sourceType: 'unsupported',
    repository: null,
    path: null,
    pin: null,
    unsupportedKind: kind,
  };
}

const CATALOG: MarketplaceCatalog = {
  plugins: [
    LOCAL,
    EXTERNAL,
    unsupported('an-npm-one', 'npm'),
    unsupported('a-pip-one', 'pip'),
    unsupported('a-command', 'command'),
    unsupported('a-blocked-one', 'blockedUrl'),
    unsupported('a-strange-one', 'unknown'),
  ],
  isLoading: false,
  error: null,
  retry: vi.fn(),
};

function renderBrowser(): ReturnType<typeof render> {
  return render(
    <MarketplaceBrowser
      marketplaces={{ names: ['official'], isLoading: false, error: null, retry: vi.fn() }}
      selected="official"
      onSelect={vi.fn()}
      catalog={CATALOG}
      search=""
      onSearchChange={vi.fn()}
      onInstall={vi.fn()}
    />,
  );
}

function flowOf(
  entry: MarketplaceCatalogEntry,
  error: AppError | null = null,
): InstallMarketplaceFlow {
  return {
    state: { marketplace: 'official', entry, installing: false, error },
    ask: vi.fn(),
    confirm: vi.fn(() => Promise.resolve()),
    cancel: vi.fn(),
  };
}

describe('the origin of each entry in the catalogue — plan 29, B-08', () => {
  it('says an entry of the marketplace is in it — S-39', () => {
    renderBrowser();

    expect(screen.getByText(en('engines.claude.marketplace.originMarketplace'))).toBeVisible();
  });

  it('says another repository by host and path, without scheme or .git — S-40', () => {
    renderBrowser();

    expect(screen.getByText('From github.com/adobe/skills')).toBeVisible();
  });

  it('names why each unsupported entry cannot be installed, with its button disabled — S-41', () => {
    renderBrowser();

    for (const key of [
      'engines.claude.marketplace.unsupportedNpm',
      'engines.claude.marketplace.unsupportedPip',
      'engines.claude.marketplace.unsupportedCommand',
      'engines.claude.marketplace.unsupportedBlockedUrl',
      'engines.claude.marketplace.unsupported',
    ]) {
      expect(screen.getByText(en(key))).toBeVisible();
    }
    const buttons = screen.getAllByRole('button', {
      name: en('engines.claude.marketplace.install'),
    });
    expect(buttons.filter((button) => button.hasAttribute('disabled'))).toHaveLength(5);
  });

  it('has every reason in Portuguese too — S-41', () => {
    for (const key of [
      'engines.claude.marketplace.originMarketplace',
      'engines.claude.marketplace.unsupportedNpm',
      'engines.claude.marketplace.unsupportedBlockedUrl',
      'engines.claude.marketplace.installExternalWarning',
    ]) {
      expect(pt(key)).not.toBe(key);
      expect(pt(key)).not.toBe(en(key));
    }
  });

  it('passes axe — S-45', async () => {
    const { container } = renderBrowser();

    expect(await axe(container)).toHaveNoViolations();
  });
});

describe('the origin in the install dialog — plan 29, B-09', () => {
  it('shows the repository, the folder, the short commit and the warning — S-42', () => {
    render(<InstallMarketplacePluginDialog flow={flowOf(EXTERNAL)} />);

    expect(screen.getByText(en('engines.claude.marketplace.installExternalWarning'))).toBeVisible();
    expect(screen.getByText('https://github.com/adobe/skills.git')).toBeVisible();
    expect(screen.getByText('plugins/creative-cloud/adobe-for-creativity')).toBeVisible();
    expect(screen.getByText(SHA.slice(0, 12))).toBeVisible();
  });

  it('shows a ref when the catalogue fixes no commit — S-43', () => {
    render(<InstallMarketplacePluginDialog flow={flowOf({ ...EXTERNAL, pin: 'v1.5.5' })} />);

    expect(screen.getByText('v1.5.5')).toBeVisible();
  });

  it('says the current version and the root when there is neither pin nor folder — S-43', () => {
    render(
      <InstallMarketplacePluginDialog flow={flowOf({ ...EXTERNAL, pin: null, path: null })} />,
    );

    expect(screen.getByText(en('engines.claude.marketplace.installPinLatest'))).toBeVisible();
    expect(screen.getByText(en('engines.claude.marketplace.installPathRoot'))).toBeVisible();
  });

  it('shows nothing of the kind for an entry of the marketplace', () => {
    render(<InstallMarketplacePluginDialog flow={flowOf(LOCAL)} />);

    expect(screen.queryByText(en('engines.claude.marketplace.installExternalWarning'))).toBeNull();
  });

  it('keeps the dialog open with the translated failure and its trace — S-44', () => {
    const failure = new AppError(
      'PLUGIN_SOURCE_UNAVAILABLE',
      'engines.claude.error.pluginSourceUnavailable',
      'trace-1',
      { marketplace: 'official' },
    );
    render(<InstallMarketplacePluginDialog flow={flowOf(EXTERNAL, failure)} />);

    expect(screen.getByRole('dialog')).toBeVisible();
    expect(screen.getByText(/trace-1/)).toBeVisible();
  });

  it('passes axe — S-45', async () => {
    const { baseElement } = render(<InstallMarketplacePluginDialog flow={flowOf(EXTERNAL)} />);

    expect(await axe(baseElement)).toHaveNoViolations();
  });
});
