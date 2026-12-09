import type { HTMLAttributes, ReactNode } from 'react';

type CardProps = HTMLAttributes<HTMLElement> & {
  title?: string;
  description?: string;
  action?: ReactNode;
};

export function Card({
  title,
  description,
  action,
  className = '',
  children,
  ...props
}: CardProps) {
  return (
    <section className={`card ${className}`} {...props}>
      {(title || action) && (
        <div className="card__heading">
          <div>
            {title && <h2>{title}</h2>}
            {description && <p>{description}</p>}
          </div>
          {action}
        </div>
      )}
      {children}
    </section>
  );
}
