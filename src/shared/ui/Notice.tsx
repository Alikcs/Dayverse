import type { ReactNode } from 'react';
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';
import { ru } from '../i18n/ru';

type NoticeProps = {
  children: ReactNode;
  title?: string;
  variant?: 'info' | 'success' | 'error';
  onDismiss?: () => void;
  className?: string;
};

export function Notice({
  children,
  title,
  variant = 'info',
  onDismiss,
  className = '',
}: NoticeProps) {
  const Icon = variant === 'error' ? AlertCircle : variant === 'success' ? CheckCircle2 : Info;
  return (
    <div
      className={`notice notice--${variant} ${className}`}
      role={variant === 'error' ? 'alert' : 'status'}
    >
      <Icon size={20} aria-hidden="true" />
      <div className="notice__content">
        {title && <strong>{title}</strong>}
        <div>{children}</div>
      </div>
      {onDismiss && (
        <button
          className="icon-button"
          type="button"
          aria-label={ru.common.close}
          onClick={onDismiss}
        >
          <X size={18} aria-hidden="true" />
        </button>
      )}
    </div>
  );
}
