import type { ReactNode } from 'react';

import { StarMark } from '@/components/StarMark';
import { cn } from '@/lib/utils';

/**
 * Small hand-drawn ornaments shared across pages. They are plain SVG, so a
 * theme can recolour them with `currentColor` and nothing is loaded remotely.
 */

export function CornerFlourish({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 40 40"
      fill="none"
      aria-hidden="true"
      className={cn('h-3.5 w-3.5', className)}
    >
      <path
        d="M2 38V16C2 8 8 2 16 2h22"
        stroke="currentColor"
        strokeWidth="1.1"
        strokeLinecap="square"
      />
      <path d="M7 38V18c0-6 5-11 11-11h20" stroke="currentColor" strokeWidth="0.7" opacity="0.7" />
      <path
        d="M13 13c3.8 1.2 5.8 3.2 7 7-3.8-1.2-5.8-3.2-7-7Z"
        fill="currentColor"
        opacity="0.85"
      />
      <circle cx="13" cy="13" r="1.1" fill="currentColor" />
    </svg>
  );
}

interface OrnateFrameProps {
  children: ReactNode;
  className?: string;
  innerClassName?: string;
  /** Hide the tiny corner flourishes for very small frames. */
  corners?: boolean;
}

/** Double-ruled frame with four tezhip corners, like a manuscript border. */
export function OrnateFrame({
  children,
  className,
  innerClassName,
  corners = true,
}: OrnateFrameProps) {
  return (
    <div className={cn('ornate-frame', className)}>
      <div className={cn('ornate-frame-inner', innerClassName)}>{children}</div>
      {corners ? (
        <>
          <CornerFlourish className="ornate-corner left-1 top-1" />
          <CornerFlourish className="ornate-corner right-1 top-1 rotate-90" />
          <CornerFlourish className="ornate-corner bottom-1 right-1 rotate-180" />
          <CornerFlourish className="ornate-corner bottom-1 left-1 -rotate-90" />
        </>
      ) : null}
    </div>
  );
}

/** Hairline with an eight-pointed star in the middle. */
export function StarDivider({
  className,
  starSize = 6,
}: {
  className?: string;
  starSize?: number;
}) {
  return (
    <div className={cn('ornate-rule', className)} aria-hidden="true">
      <span className="ornate-rule-line" />
      <StarMark size={starSize} className="text-gold/80" />
      <span className="ornate-rule-line" />
    </div>
  );
}

/** Circular double-ring frame for avatars and small emblems. */
export function Medallion({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <span className={cn('medallion', className)}>
      <span className="medallion-inner">{children}</span>
    </span>
  );
}
