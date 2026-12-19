import type { ReactNode } from 'react';

import { MurakebeMark } from '@/components/MurakebeMark';
import { StarDivider } from '@/components/Ornament';
import { cn } from '@/lib/utils';

interface NoticeProps {
  eyebrow?: string;
  title: string;
  message?: string;
  action?: ReactNode;
  className?: string;
}

/** Empty/error state: a framed plaque under the mark, never a bare centered blob. */
export function Notice({ eyebrow, title, message, action, className }: NoticeProps) {
  return (
    <div
      className={cn(
        'mx-auto flex max-w-md flex-col items-center px-6 py-20 text-center animate-rise sm:py-28',
        className,
      )}
    >
      <div className="relative mb-8">
        <span
          aria-hidden="true"
          className="absolute inset-0 -z-10 rounded-full bg-gold/10 blur-2xl"
        />
        <MurakebeMark size={76} className="opacity-90" />
      </div>
      {eyebrow ? <p className="eyebrow mb-3">{eyebrow}</p> : null}
      <h2 className="max-w-sm font-serif text-[26px] font-medium leading-tight text-fg sm:text-[30px]">
        {title}
      </h2>
      <StarDivider className="mt-5 w-36" starSize={4} />
      {message ? (
        <p className="mt-5 max-w-sm text-[13.5px] leading-relaxed text-muted">{message}</p>
      ) : null}
      {action ? <div className="mt-7">{action}</div> : null}
    </div>
  );
}
