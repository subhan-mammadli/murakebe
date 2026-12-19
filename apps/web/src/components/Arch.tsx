import { cn } from '@/lib/utils';

interface ArchProps {
  className?: string;
  strokeWidth?: number;
}

/**
 * The murakebe niche: a pointed arch with an inner hairline, a star finial and
 * a base moulding. Still spare, but read as architecture rather than a single
 * outline.
 */
export function Arch({ className, strokeWidth = 1.25 }: ArchProps) {
  return (
    <svg
      viewBox="0 0 320 480"
      fill="none"
      aria-hidden="true"
      preserveAspectRatio="none"
      className={cn('pointer-events-none', className)}
    >
      <path
        d="M40 470V244C40 148 101 62 160 26C219 62 280 148 280 244V470"
        stroke="currentColor"
        strokeWidth={strokeWidth}
        vectorEffect="non-scaling-stroke"
        strokeLinecap="square"
      />
      <path
        d="M52 470V246C52 156 108 76 160 42C212 76 268 156 268 246V470"
        stroke="currentColor"
        strokeWidth={strokeWidth * 0.6}
        opacity="0.65"
        vectorEffect="non-scaling-stroke"
        strokeLinecap="square"
      />
      <path
        d="M32 466h256"
        stroke="currentColor"
        strokeWidth={strokeWidth}
        vectorEffect="non-scaling-stroke"
      />
      <path
        d="M32 474h256"
        stroke="currentColor"
        strokeWidth={strokeWidth * 0.6}
        opacity="0.65"
        vectorEffect="non-scaling-stroke"
      />
      <path
        d="M160 2l3.4 5.6L169 11l-5.6 3.4L160 20l-3.4-5.6L151 11l5.6-3.4Z"
        fill="currentColor"
        opacity="0.9"
      />
      <circle cx="160" cy="42" r="2.2" fill="currentColor" opacity="0.8" />
    </svg>
  );
}
