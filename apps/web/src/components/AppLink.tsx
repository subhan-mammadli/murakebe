import type { AnchorHTMLAttributes, MouseEventHandler } from 'react';
import { useNavigate } from 'react-router-dom';

import { inAppTarget } from '@/lib/links';
import { isNative } from '@/lib/native';

type AppLinkProps = Omit<AnchorHTMLAttributes<HTMLAnchorElement>, 'href' | 'rel' | 'target'> & {
  href: string;
};

/**
 * A web link that stays inside murakebe on Android: YouTube videos/playlists
 * open their screens, single TikTok/Instagram posts open the clean external
 * page, and everything else opens the in-app browser overlay. On the web it is
 * a normal new-tab anchor.
 */
export function AppLink({ href, onClick, children, ...rest }: AppLinkProps) {
  const navigate = useNavigate();
  const native = isNative();

  if (!native) {
    return (
      <a href={href} target="_blank" rel="noopener noreferrer" onClick={onClick} {...rest}>
        {children}
      </a>
    );
  }

  const handleClick: MouseEventHandler<HTMLAnchorElement> = (event) => {
    onClick?.(event);
    if (event.defaultPrevented) return;
    const target = inAppTarget(href);
    if (!target) return;
    event.preventDefault();
    navigate(target);
  };

  return (
    <a href={href} onClick={handleClick} {...rest}>
      {children}
    </a>
  );
}
