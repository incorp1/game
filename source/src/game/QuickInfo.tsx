import type { ReactNode } from 'react';

export function Values({ text }: { text: string }) {
  return <>{text.split(/([+−×-]?\d+(?:[.,]\d+)?%?)/g).map((part, i) => i % 2 ? <strong className="value-number" key={i}>{part}</strong> : part)}</>;
}

export function More({ title, children }: { title: ReactNode; children: ReactNode }) {
  return <details className="quick-more"><summary>{title}</summary><div>{children}</div></details>;
}

// Не разрываем условия по запятым, сокращениям или десятичной точке.
export function Effect({ text }: { text: string }) {
  const sentences = text.replace(/([.!?])\s+(?=[А-ЯЁA-Z])/g, '$1\n').split('\n');
  if (text.length < 88 || sentences.length < 2) return <Values text={text}/>;
  return <><Values text={sentences[0]}/><More title="Подробнее"><Values text={sentences.slice(1).join(' ')}/></More></>;
}
