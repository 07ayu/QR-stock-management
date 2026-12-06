import React from 'react';

export type BadgeVariant = 'success' | 'warning' | 'danger' | 'info' | 'neutral' | 'purple';

interface BadgeProps {
  children: React.ReactNode;
  variant?: BadgeVariant;
  size?: 'sm' | 'md';
  className?: string;
  icon?: React.ReactNode;
  dot?: boolean;
}

export const Badge: React.FC<BadgeProps> = ({
  children,
  variant = 'neutral',
  size = 'sm',
  className = '',
  icon,
  dot = false,
}) => {
  const variantStyles: Record<BadgeVariant, { bg: string; dot: string }> = {
    success: {
      bg: 'bg-emerald-50/90 text-emerald-700 border-emerald-200/80',
      dot: 'bg-emerald-500',
    },
    warning: {
      bg: 'bg-amber-50/90 text-amber-700 border-amber-200/80',
      dot: 'bg-amber-500',
    },
    danger: {
      bg: 'bg-rose-50/90 text-rose-700 border-rose-200/80',
      dot: 'bg-rose-500',
    },
    info: {
      bg: 'bg-blue-50/90 text-blue-700 border-blue-200/80',
      dot: 'bg-blue-500',
    },
    neutral: {
      bg: 'bg-slate-100 text-slate-700 border-slate-200/80',
      dot: 'bg-slate-400',
    },
    purple: {
      bg: 'bg-violet-50/90 text-violet-700 border-violet-200/80',
      dot: 'bg-violet-500',
    },
  };

  const sizeStyles = {
    sm: 'text-[11px] px-2 py-0.5 font-medium leading-normal',
    md: 'text-xs px-2.5 py-1 font-semibold leading-normal',
  };

  const current = variantStyles[variant];

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-md border ${current.bg} ${sizeStyles[size]} ${className}`}
    >
      {dot && (
        <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${current.dot}`} aria-hidden="true" />
      )}
      {icon && <span className="inline-block shrink-0">{icon}</span>}
      <span className="truncate">{children}</span>
    </span>
  );
};
