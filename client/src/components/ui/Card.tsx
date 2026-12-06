import React from 'react';

interface CardProps {
  children: React.ReactNode;
  className?: string;
  onClick?: () => void;
  id?: string;
}

export const Card: React.FC<CardProps> = ({ children, className = '', onClick, id }) => {
  return (
    <div
      id={id}
      onClick={onClick}
      className={`min-w-0 bg-white rounded-xl border border-slate-200/85 shadow-xs transition-shadow duration-150 ${
        onClick ? 'cursor-pointer hover:shadow-sm' : ''
      } ${className}`}
    >
      {children}
    </div>
  );
};

export const CardHeader: React.FC<{
  title: string;
  subtitle?: string;
  action?: React.ReactNode;
  className?: string;
}> = ({ title, subtitle, action, className = '' }) => {
  return (
    <div
      className={`px-4 sm:px-5 py-3.5 sm:py-4 border-b border-slate-100/90 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 min-w-0 ${className}`}
    >
      <div className="min-w-0">
        <h3 className="text-sm font-semibold text-slate-900 tracking-tight break-words">{title}</h3>
        {subtitle && <p className="text-xs text-slate-500 mt-0.5 leading-relaxed break-words">{subtitle}</p>}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
};

export const CardContent: React.FC<{
  children: React.ReactNode;
  className?: string;
  noPadding?: boolean;
}> = ({ children, className = '', noPadding = false }) => {
  return <div className={`min-w-0 ${noPadding ? '' : 'p-4 sm:p-5'} ${className}`}>{children}</div>;
};

interface MetricCardProps {
  title: string;
  value: string | number;
  subtitle?: string;
  icon: React.ReactNode;
  trend?: {
    value: string;
    isPositive: boolean;
  };
  badge?: React.ReactNode;
  accent?: 'blue' | 'emerald' | 'purple' | 'amber' | 'slate';
  className?: string;
}

export const MetricCard: React.FC<MetricCardProps> = ({
  title,
  value,
  subtitle,
  icon,
  trend,
  badge,
  accent = 'blue',
  className = '',
}) => {
  const accentIconStyles = {
    blue: 'bg-blue-50 text-blue-600 border-blue-100',
    emerald: 'bg-emerald-50 text-emerald-600 border-emerald-100',
    purple: 'bg-violet-50 text-violet-600 border-violet-100',
    amber: 'bg-amber-50 text-amber-600 border-amber-100',
    slate: 'bg-slate-100 text-slate-700 border-slate-200',
  };

  return (
    <div
      className={`min-w-0 bg-white rounded-xl border border-slate-200/85 p-4 sm:p-5 shadow-xs hover:border-slate-300 transition-all duration-150 ${className}`}
    >
      <div className="flex items-center justify-between gap-3">
        <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
          {title}
        </span>
        <div
          className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 border ${accentIconStyles[accent]}`}
        >
          {icon}
        </div>
      </div>

      <div className="mt-3 flex items-baseline justify-between gap-2 flex-wrap">
        <span className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight font-mono break-all">
          {value}
        </span>
        {badge}
      </div>

      {(subtitle || trend) && (
        <div className="mt-2.5 flex items-center gap-2 text-xs">
          {trend && (
            <span
              className={`font-semibold inline-flex items-center gap-0.5 ${
                trend.isPositive ? 'text-emerald-700' : 'text-rose-600'
              }`}
            >
              {trend.value}
            </span>
          )}
          {subtitle && <span className="text-slate-500 text-[11px]">{subtitle}</span>}
        </div>
      )}
    </div>
  );
};
