import type { ReactNode } from 'react';
import { Info } from 'lucide-react';
import * as Popover from '@radix-ui/react-popover';
import './game-tip.css';

export function GameTip({ label, children }: { label: string; children: ReactNode }) {
  return <Popover.Root>
    <Popover.Trigger type="button" className="game-tip-trigger" aria-label={label}>
      <Info size={15} aria-hidden="true" />
    </Popover.Trigger>
    <Popover.Portal>
      <Popover.Content className="game-tip-content" aria-label={label} sideOffset={4} collisionPadding={8}>
        {children}
        <Popover.Arrow className="game-tip-arrow" />
      </Popover.Content>
    </Popover.Portal>
  </Popover.Root>;
}
