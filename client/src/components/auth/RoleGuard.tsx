import React from 'react';
import { Navigate } from 'react-router-dom';
import { useAuth } from '../../hooks/useAuth';
import { isOwner, type UserRole } from '../../types';
import { ShieldAlert } from 'lucide-react';
import { Button } from '../ui/Button';

interface RoleGuardProps {
  allowedRoles: UserRole[];
  children: React.ReactNode;
  fallbackPath?: string;
  showForbiddenNotice?: boolean;
}

export const RoleGuard: React.FC<RoleGuardProps> = ({
  allowedRoles,
  children,
  fallbackPath = '/',
  showForbiddenNotice = false,
}) => {
  const { role } = useAuth();

  const hasAccess = allowedRoles.some((allowed) => {
    if (allowed === 'OWNER' || allowed === 'admin') {
      return isOwner(role);
    }
    return role === allowed;
  });

  if (!hasAccess) {
    if (showForbiddenNotice) {
      return (
        <div className="min-h-[50vh] flex flex-col items-center justify-center p-6 text-center">
          <div className="w-12 h-12 rounded-xl bg-amber-50 border border-amber-200 text-amber-600 flex items-center justify-center mb-4">
            <ShieldAlert className="w-6 h-6" />
          </div>
          <h2 className="text-lg font-bold text-slate-800 mb-1">Access Restricted</h2>
          <p className="text-sm text-slate-500 max-w-md mb-6">
            This module requires owner authorization. Your current role does not have permission to view or manage these records.
          </p>
          <Button variant="secondary" onClick={() => window.history.back()}>
            Go Back
          </Button>
        </div>
      );
    }

    return <Navigate to={fallbackPath} replace />;
  }

  return <>{children}</>;
};
