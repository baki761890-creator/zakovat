import { useState } from 'react';
import { DEFAULT_AVATAR_PATH } from '../../constants';

interface AvatarProps {
  src?: string;
  alt: string;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  isOnline?: boolean;
}

const SIZE_CLASSES: Record<NonNullable<AvatarProps['size']>, string> = {
  xs: 'w-7 h-7 text-xs',
  sm: 'w-9 h-9 text-xs',
  md: 'w-11 h-11 text-sm',
  lg: 'w-16 h-16 text-lg',
  xl: 'w-24 h-24 text-2xl',
};

export function Avatar({ src, alt, size = 'md', isOnline }: AvatarProps) {
  const [failed, setFailed] = useState(false);
  const initials = (alt || 'Z')
    .split(/\s+/)
    .map((s) => s[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  const resolvedSrc = !failed && src ? src : DEFAULT_AVATAR_PATH;

  return (
    <div className={`relative inline-flex shrink-0 ${SIZE_CLASSES[size]}`}>
      {!failed ? (
        <img
          src={resolvedSrc}
          alt={alt}
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          className="w-full h-full rounded-xl object-cover border border-[#E2E8F0] dark:border-[#263449] bg-[#EEF2F9] dark:bg-[#111827]"
        />
      ) : (
        <div className="w-full h-full rounded-xl border border-[#E2E8F0] dark:border-[#263449] bg-gradient-to-br from-[#4F46E5]/10 to-[#0EA5E9]/15 dark:from-[#1E293B] dark:to-[#111827] flex items-center justify-center font-display font-bold text-[#4F46E5] dark:text-[#818CF8]">
          {initials}
        </div>
      )}
      {typeof isOnline === 'boolean' && (
        <span
          title={isOnline ? 'Online' : 'Offline'}
          className={`absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full border-2 border-[#FFFFFF] dark:border-[#0B1020] ${
            isOnline ? 'bg-[#16A34A] dark:bg-[#22C55E]' : 'bg-[#94A3B8] dark:bg-[#475569]'
          }`}
        />
      )}
    </div>
  );
}
