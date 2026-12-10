import { createContext, useContext } from 'react';
import type { Notice } from './notices';

export const NoticeContext = createContext<{ queued: Notice[]; dismiss: (keys: string[]) => void }>({ queued: [], dismiss: () => undefined });

export function NoticeMark({ match, compact = false }: { match: string; compact?: boolean }) {
  const { queued, dismiss } = useContext(NoticeContext);
  const entries = queued.filter(({ key }) => key === match || (match.endsWith(':') && key.startsWith(match)));
  if (!entries.length) return null;
  const keys = entries.map(({ key }) => key);
  const title = entries.map((n) => n.title).join(', ');
  const badge = <span aria-hidden="true" className="inline-block whitespace-nowrap rounded-full border border-[#906631] bg-[#36291e] px-1.5 py-0.5 align-middle text-[9px] font-semibold leading-none text-[#ffda9a]">{compact ? entries.length : entries.length > 1 ? `Новое · ${entries.length}` : 'Новое'}</span>;
  if (compact) return <span data-notice-keys={keys.join(' ')} className="ml-1" role="img" aria-label={`Новое: ${title}`}>{badge}</span>;
  return <button type="button" data-notice-keys={keys.join(' ')} className="ml-1 inline-flex min-h-11 items-center px-1 align-middle" aria-label={`Отметить прочитанным: ${title}`} onClick={() => dismiss(keys)}>{badge}</button>;
}
