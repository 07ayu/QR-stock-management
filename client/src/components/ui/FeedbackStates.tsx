import React, { useEffect, useState } from 'react';
import { AlertCircle, Inbox, RefreshCw, WifiOff } from 'lucide-react';
import { Button } from './Button';

export const EmptyState: React.FC<{
  title: string;
  description: string;
  icon?: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
}> = ({ title, description, icon, action, className = '' }) => {
  return (
    <div
      className={`text-center py-10 px-4 bg-slate-50/50 rounded-xl border border-dashed border-slate-200/90 ${className}`}
    >
      <div className="w-10 h-10 rounded-xl bg-white text-slate-400 flex items-center justify-center mx-auto mb-2.5 border border-slate-200">
        {icon || <Inbox className="w-5 h-5 text-slate-400" />}
      </div>
      <h4 className="text-sm font-semibold text-slate-800">{title}</h4>
      <p className="text-xs text-slate-500 max-w-sm mx-auto mt-1 mb-4">
        {description}
      </p>
      {action && <div className="inline-block">{action}</div>}
    </div>
  );
};

export const LoadingState: React.FC<{
  message?: string;
  className?: string;
}> = ({ message = 'Loading...', className = '' }) => {
  return (
    <div className={`flex flex-col items-center justify-center py-14 px-4 ${className}`}>
      <div className="w-7 h-7 border-2 border-slate-200 border-t-blue-600 rounded-full animate-spin mb-2.5" />
      <p className="text-xs text-slate-500">{message}</p>
    </div>
  );
};

export const ErrorState: React.FC<{
  title?: string;
  message: string;
  onRetry?: () => void;
  className?: string;
}> = ({ title = 'Could not load data', message, onRetry, className = '' }) => {
  return (
    <div
      className={`bg-rose-50/70 border border-rose-200/80 rounded-xl p-6 text-center ${className}`}
    >
      <div className="w-10 h-10 rounded-full bg-rose-100/80 text-rose-600 flex items-center justify-center mx-auto mb-2.5">
        <AlertCircle className="w-5 h-5" />
      </div>
      <h4 className="text-sm font-semibold text-rose-950">{title}</h4>
      <p className="text-xs text-rose-700/90 max-w-md mx-auto mt-1 mb-4">
        {message}
      </p>
      {onRetry && (
        <Button
          size="sm"
          variant="danger"
          onClick={onRetry}
          icon={<RefreshCw className="w-3.5 h-3.5" />}
        >
          Try Again
        </Button>
      )}
    </div>
  );
};

export const DemoBanner: React.FC = () => {
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  useEffect(() => {
    const goOnline = () => setIsOnline(true);
    const goOffline = () => setIsOnline(false);
    window.addEventListener('online', goOnline);
    window.addEventListener('offline', goOffline);
    return () => {
      window.removeEventListener('online', goOnline);
      window.removeEventListener('offline', goOffline);
    };
  }, []);

  if (isOnline) {
    return null;
  }

  return (
    <div className="bg-rose-950 text-rose-100 px-4 py-1.5 text-xs flex items-center justify-center gap-2">
      <WifiOff className="w-3.5 h-3.5 shrink-0" />
      <span>You are offline. Stock and sales updates require an internet connection.</span>
    </div>
  );
};
