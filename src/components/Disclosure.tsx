import type { ComponentPropsWithoutRef, ReactNode } from 'react';

type Props = Omit<ComponentPropsWithoutRef<'details'>, 'children'> & {
  label: ReactNode;
  count?: number;
  children: ReactNode;
};

/** Native disclosure behavior with one shared visual and keyboard treatment. */
export function Disclosure({ label, count, children, className = '', ...props }: Props) {
  return <details {...props} className={`disclosure ${className}`}>
    <summary className="disclosure-trigger">{label}{count !== undefined && ` (${count})`}</summary>
    {children}
  </details>;
}
