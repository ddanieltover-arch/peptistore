import React from 'react';
import { Link } from 'react-router-dom';

type SmartLinkProps = {
  to: string;
  children: React.ReactNode;
  external?: boolean;
  className?: string;
};

export function SmartLink({ to, children, external = false, className = '' }: SmartLinkProps) {
  const baseClass =
    'text-blue-700 hover:text-blue-900 underline decoration-blue-200 underline-offset-4 hover:decoration-blue-600 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2 rounded-sm';
  const combined = className ? `${baseClass} ${className}` : baseClass;

  if (external || /^https?:\/\//i.test(to)) {
    return (
      <a
        href={to}
        target="_blank"
        rel="noopener noreferrer"
        data-autolink="1"
        className={combined}
      >
        {children}
      </a>
    );
  }

  return (
    <Link to={to} data-autolink="1" className={combined}>
      {children}
    </Link>
  );
}
