import type { ReactNode } from 'react';

import type { RowView } from '../lib/usage-rows';

/**
 * The name of a row, as the button that does its first action — filter by it, or open its detail
 * (B-17) — with the full name as its tooltip. The same in the table and in the list of a phone.
 */
export function UsageRowPrimary({
  view,
  className,
  children,
}: {
  readonly view: RowView;
  readonly className: string;
  readonly children: ReactNode;
}): React.JSX.Element {
  const { primary } = view;

  return (
    <button
      type="button"
      title={view.name.full}
      disabled={primary === undefined || !primary.available()}
      className={className}
      onClick={() => primary?.run()}
    >
      {children}
    </button>
  );
}
