import React, { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Plus, Users, AlertCircle, CheckCircle, Key, Power, Copy, Check, RefreshCw } from 'lucide-react';
import { userService, type CreateStaffInput, type UpdateStaffInput } from '../../services/userService';
import type { User, UserRole } from '../../types';
import { isOwner } from '../../types';
import { useAuth } from '../../hooks/useAuth';
import { Button } from '../../components/ui/Button';
import { Card, CardHeader, CardContent } from '../../components/ui/Card';
import { Badge } from '../../components/ui/Badge';
import { Modal } from '../../components/ui/Modal';
import { Input, Select } from '../../components/ui/Input';
import { LoadingState, EmptyState } from '../../components/ui/FeedbackStates';

function generateStaffPassword(): string {
  const digits = Math.floor(1000 + Math.random() * 9000);
  return `Shop@${digits}`;
}

export const UsersPage: React.FC = () => {
  const { role } = useAuth();
  const queryClient = useQueryClient();

  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [passwordResetUser, setPasswordResetUser] = useState<User | null>(null);
  const [sharedCredentials, setSharedCredentials] = useState<{
    name: string;
    email: string;
    password: string;
  } | null>(null);
  const [copiedCreds, setCopiedCreds] = useState(false);

  const [createForm, setCreateForm] = useState<CreateStaffInput>({
    fullName: '',
    email: '',
    password: '',
    role: 'SALES_PERSON',
  });
  const [newPassword, setNewPassword] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const canManage = isOwner(role);

  const { data: users = [], isLoading } = useQuery({
    queryKey: ['users'],
    queryFn: () => userService.getUsers(),
    enabled: canManage,
  });

  const createMutation = useMutation({
    mutationFn: (data: CreateStaffInput) => userService.createUser(data),
    onSuccess: (newUser, vars) => {
      queryClient.invalidateQueries({ queryKey: ['users'] });
      setIsAddModalOpen(false);
      setSharedCredentials({
        name: vars.fullName.trim(),
        email: newUser.email,
        password: vars.password,
      });
      setCopiedCreds(false);
      setCreateForm({ fullName: '', email: '', password: '', role: 'SALES_PERSON' });
      setSuccessMsg(`Added ${newUser.email}.`);
      setTimeout(() => setSuccessMsg(null), 4000);
      setFormError(null);
    },
    onError: (err: unknown) => {
      setFormError(err instanceof Error ? err.message : 'Failed to add staff');
    },
  });

  const updateMutation = useMutation({
    mutationFn: ({ id, data }: { id: string; data: UpdateStaffInput }) =>
      userService.updateUser(id, data),
    onSuccess: (updated) => {
      queryClient.invalidateQueries({ queryKey: ['users'] });
      setSuccessMsg(`Updated ${updated.name}.`);
      setTimeout(() => setSuccessMsg(null), 4000);
    },
    onError: (err: unknown) => {
      setFormError(err instanceof Error ? err.message : 'Failed to update staff');
    },
  });

  const passwordMutation = useMutation({
    mutationFn: ({ id, pass }: { id: string; pass: string }) =>
      userService.changePassword(id, pass),
    onSuccess: (_res, vars) => {
      if (passwordResetUser) {
        setSharedCredentials({
          name: passwordResetUser.name,
          email: passwordResetUser.email,
          password: vars.pass,
        });
        setCopiedCreds(false);
      }
      setPasswordResetUser(null);
      setNewPassword('');
      setSuccessMsg('Password updated.');
      setTimeout(() => setSuccessMsg(null), 4000);
      setFormError(null);
    },
    onError: (err: unknown) => {
      setFormError(err instanceof Error ? err.message : 'Failed to update password');
    },
  });

  const handleCopyCredentials = async () => {
    if (!sharedCredentials) return;
    const text = `Stock Manager Login (${sharedCredentials.name})\nEmail: ${sharedCredentials.email}\nPassword: ${sharedCredentials.password}`;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedCreds(true);
      setTimeout(() => setCopiedCreds(false), 2500);
    } catch {
      // Fallback ignored if clipboard blocked
    }
  };

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!createForm.fullName.trim()) {
      setFormError('Name is required.');
      return;
    }
    if (!createForm.email.trim()) {
      setFormError('Email is required.');
      return;
    }
    if (createForm.password.length < 8) {
      setFormError('Password must be at least 8 characters.');
      return;
    }

    createMutation.mutate(createForm);
  };

  const handlePasswordSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!passwordResetUser) return;
    setFormError(null);

    if (newPassword.length < 8) {
      setFormError('Password must be at least 8 characters.');
      return;
    }

    passwordMutation.mutate({
      id: passwordResetUser.id,
      pass: newPassword,
    });
  };

  const handleToggleActive = (user: User) => {
    updateMutation.mutate({
      id: user.id,
      data: { isActive: !user.isActive },
    });
  };

  if (!canManage) {
    return (
      <div className="p-6">
        <EmptyState
          title="Owner Only"
          description="Only owners can manage staff accounts."
        />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
          Staff
        </h1>

        <Button
          size="sm"
          onClick={() => {
            setCreateForm({ fullName: '', email: '', password: '', role: 'SALES_PERSON' });
            setFormError(null);
            setIsAddModalOpen(true);
          }}
          icon={<Plus className="w-3.5 h-3.5" />}
        >
          Add Staff
        </Button>
      </div>

      {successMsg && (
        <div className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-lg text-xs flex items-center gap-2">
          <CheckCircle className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      {sharedCredentials && (
        <div className="p-4 bg-blue-50 border border-blue-200 rounded-xl text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-1 min-w-0">
            <div className="font-bold text-blue-950">
              Login Details for {sharedCredentials.name}
            </div>
            <div className="text-blue-900 font-mono break-all">
              Email: {sharedCredentials.email} · Password: {sharedCredentials.password}
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <Button
              size="sm"
              variant="primary"
              onClick={() => void handleCopyCredentials()}
              icon={copiedCreds ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
            >
              {copiedCreds ? 'Copied!' : 'Copy Login Info'}
            </Button>
            <button
              type="button"
              onClick={() => setSharedCredentials(null)}
              className="text-xs font-semibold text-blue-700 px-2 py-1"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      <Card>
        <CardHeader title={`Accounts (${users.length})`} />
        <CardContent className="p-0">
          {isLoading ? (
            <LoadingState message="Loading staff..." />
          ) : users.length === 0 ? (
            <div className="p-6">
              <EmptyState
                title="No staff yet"
                description="Add staff accounts so they can check stock and make sales."
                action={
                  <Button size="sm" onClick={() => setIsAddModalOpen(true)}>
                    Add Staff
                  </Button>
                }
              />
            </div>
          ) : (
            <>
              {/* Mobile Staff Cards (< md) */}
              <div className="md:hidden divide-y divide-slate-100">
                {users.map((u) => (
                  <div key={u.id} className="p-4 space-y-2.5 text-xs">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <div className="font-semibold text-sm text-slate-900 flex items-center gap-1.5">
                          <Users className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                          <span className="break-words">{u.name}</span>
                        </div>
                        <div className="font-mono text-slate-500 mt-0.5 break-all">{u.email}</div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <Badge variant={isOwner(u.role) ? 'warning' : 'info'}>
                          {isOwner(u.role) ? 'Owner' : 'Staff'}
                        </Badge>
                        <Badge variant={u.isActive !== false ? 'success' : 'neutral'}>
                          {u.isActive !== false ? 'Active' : 'Inactive'}
                        </Badge>
                      </div>
                    </div>

                    <div className="flex items-center justify-end gap-2 pt-1 border-t border-slate-100">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          setPasswordResetUser(u);
                          setNewPassword('');
                          setFormError(null);
                        }}
                        icon={<Key className="w-3.5 h-3.5" />}
                      >
                        Reset Password
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => handleToggleActive(u)}
                        icon={<Power className="w-3.5 h-3.5" />}
                        className={u.isActive !== false ? 'text-rose-600' : 'text-emerald-700'}
                      >
                        {u.isActive !== false ? 'Disable' : 'Enable'}
                      </Button>
                    </div>
                  </div>
                ))}
              </div>

              {/* Desktop Table (>= md) */}
              <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                  <tr>
                    <th className="py-3 px-4">Name</th>
                    <th className="py-3 px-4">Email</th>
                    <th className="py-3 px-4">Role</th>
                    <th className="py-3 px-4 text-center">Status</th>
                    <th className="py-3 px-4 text-center">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {users.map((u) => (
                    <tr key={u.id} className="hover:bg-slate-50/70 transition">
                      <td className="py-3 px-4 font-semibold text-slate-900 flex items-center gap-2">
                        <Users className="w-3.5 h-3.5 text-blue-600" />
                        <span>{u.name}</span>
                      </td>
                      <td className="py-3 px-4 font-mono text-slate-600">{u.email}</td>
                      <td className="py-3 px-4">
                        <Badge variant={isOwner(u.role) ? 'warning' : 'info'}>
                          {isOwner(u.role) ? 'Owner' : 'Staff'}
                        </Badge>
                      </td>
                      <td className="py-3 px-4 text-center">
                        <Badge variant={u.isActive !== false ? 'success' : 'neutral'}>
                          {u.isActive !== false ? 'Active' : 'Inactive'}
                        </Badge>
                      </td>
                      <td className="py-3 px-4 text-center">
                        <div className="flex items-center justify-center gap-1.5">
                          <button
                            onClick={() => {
                              setPasswordResetUser(u);
                              setNewPassword('');
                              setFormError(null);
                            }}
                            className="p-1 text-slate-500 hover:text-amber-600 hover:bg-amber-50 rounded transition"
                            title="Reset Password"
                          >
                            <Key className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => handleToggleActive(u)}
                            className={`p-1 rounded transition ${
                              u.isActive !== false
                                ? 'text-slate-400 hover:text-rose-600 hover:bg-rose-50'
                                : 'text-slate-400 hover:text-emerald-600 hover:bg-emerald-50'
                            }`}
                            title={u.isActive !== false ? 'Disable' : 'Enable'}
                          >
                            <Power className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              </div>
            </>
          )}
        </CardContent>
      </Card>

      {/* Add Staff Modal */}
      <Modal
        isOpen={isAddModalOpen}
        onClose={() => setIsAddModalOpen(false)}
        title="Add Staff"
      >
        <form onSubmit={handleCreateSubmit} className="space-y-4">
          {formError && (
            <div className="p-3 bg-rose-50 border border-rose-200 rounded-lg flex items-start gap-2 text-xs text-rose-700">
              <AlertCircle className="w-4 h-4 shrink-0 text-rose-600 mt-0.5" />
              <span>{formError}</span>
            </div>
          )}

          <Input
            label="Name"
            placeholder="e.g. Ramesh Patel"
            value={createForm.fullName}
            onChange={(e) => setCreateForm({ ...createForm, fullName: e.target.value })}
            required
          />

          <Input
            label="Email"
            type="email"
            placeholder="e.g. ramesh@store.com"
            value={createForm.email}
            onChange={(e) => setCreateForm({ ...createForm, email: e.target.value })}
            required
          />

          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="block text-xs font-medium text-slate-700">
                Password <span className="text-rose-500">*</span>
              </label>
              <button
                type="button"
                onClick={() => setCreateForm({ ...createForm, password: generateStaffPassword() })}
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-600 hover:text-blue-700"
              >
                <RefreshCw className="w-3 h-3" />
                <span>Generate</span>
              </button>
            </div>
            <input
              type="text"
              placeholder="At least 8 characters"
              value={createForm.password}
              onChange={(e) => setCreateForm({ ...createForm, password: e.target.value })}
              className="w-full px-3 py-2 text-xs sm:text-sm bg-white border border-slate-200 rounded-lg font-mono focus:outline-none focus:ring-2 focus:ring-blue-500"
              required
            />
          </div>

          <Select
            label="Role"
            value={createForm.role}
            onChange={(e) => setCreateForm({ ...createForm, role: e.target.value as UserRole })}
            options={[
              { label: 'Staff (POS & Stock Lookup)', value: 'SALES_PERSON' },
              { label: 'Owner (Full Access)', value: 'OWNER' },
            ]}
            required
          />

          <div className="pt-2 flex justify-end gap-2 border-t border-slate-100">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setIsAddModalOpen(false)}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              size="sm"
              loading={createMutation.isPending}
            >
              Save
            </Button>
          </div>
        </form>
      </Modal>

      {/* Password Reset Modal */}
      {passwordResetUser && (
        <Modal
          isOpen={true}
          onClose={() => setPasswordResetUser(null)}
          title="Reset Password"
          subtitle={passwordResetUser.name}
        >
          <form onSubmit={handlePasswordSubmit} className="space-y-4">
            {formError && (
              <div className="p-3 bg-rose-50 border border-rose-200 rounded-lg flex items-start gap-2 text-xs text-rose-700">
                <AlertCircle className="w-4 h-4 shrink-0 text-rose-600 mt-0.5" />
                <span>{formError}</span>
              </div>
            )}

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="block text-xs font-medium text-slate-700">
                  New Password <span className="text-rose-500">*</span>
                </label>
                <button
                  type="button"
                  onClick={() => setNewPassword(generateStaffPassword())}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-600 hover:text-blue-700"
                >
                  <RefreshCw className="w-3 h-3" />
                  <span>Generate</span>
                </button>
              </div>
              <input
                type="text"
                placeholder="At least 8 characters"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="w-full px-3 py-2 text-xs sm:text-sm bg-white border border-slate-200 rounded-lg font-mono focus:outline-none focus:ring-2 focus:ring-blue-500"
                required
              />
            </div>

            <div className="pt-2 flex justify-end gap-2 border-t border-slate-100">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setPasswordResetUser(null)}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                size="sm"
                loading={passwordMutation.isPending}
              >
                Update Password
              </Button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
};
