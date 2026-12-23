import { useState } from 'react';
import { getShopItem } from '../data/shopItems';
import { safeImageUrl } from '../lib/validators';
import { FrameGojoOverlay } from './BannerArtwork';

interface AvatarViewProps {
  name: string;
  color: string;
  avatarUrl?: string;
  frameId?: string;
  sizeClass?: string;
  textClass?: string;
}

export function AvatarView({
  name,
  color,
  avatarUrl,
  frameId,
  sizeClass = 'w-10 h-10 rounded-full',
  textClass = 'text-sm',
}: AvatarViewProps) {
  const [broken, setBroken] = useState(false);
  const frameCss = getShopItem(frameId)?.css || '';
  const initial = (name?.trim()?.[0] || 'U').toUpperCase();
  const safeAvatarUrl = safeImageUrl(avatarUrl);

  return (
    <div className={`relative shrink-0 ${sizeClass} ${frameCss ? `avatar-frame ${frameCss}` : ''}`}>
      <div
        className="relative z-[2] w-full h-full rounded-[inherit] overflow-hidden flex items-center justify-center font-bold text-white select-none"
        style={{ backgroundColor: color || '#7c5cff' }}
      >
        {safeAvatarUrl && !broken ? (
          <img
            src={safeAvatarUrl}
            alt={name}
            referrerPolicy="no-referrer"
            onError={() => setBroken(true)}
            className="w-full h-full object-cover"
          />
        ) : (
          <span className={textClass}>{initial}</span>
        )}
      </div>
      <FrameGojoOverlay frameCss={frameCss} />
    </div>
  );
}
