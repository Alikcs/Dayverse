import { UserRound } from 'lucide-react';
import { ru } from '../i18n/ru';

export function Avatar({
  src,
  name = '',
  size = 'normal',
}: {
  src?: string | null;
  name?: string;
  size?: 'small' | 'normal' | 'large';
}) {
  const initials = name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => [...part][0])
    .join('')
    .toLocaleUpperCase('ru');
  return (
    <span className={`avatar avatar--${size}`}>
      {src ? (
        <img src={src} alt={ru.profile.avatarAlt} />
      ) : (
        <span aria-hidden="true">
          {initials || <UserRound size={size === 'large' ? 32 : 20} />}
        </span>
      )}
    </span>
  );
}
