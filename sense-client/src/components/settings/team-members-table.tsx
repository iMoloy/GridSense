'use client';

import { useState } from 'react';
import { Users, UserPlus, Loader2, X } from 'lucide-react';
import type { TeamUser, Role } from '@/types';
import { cn } from '@/lib/utils';
import {
  inviteTeamUser,
  updateTeamUserRole,
  updateTeamUserStatus,
} from '@/lib/api';

interface TeamMembersTableProps {
  initialTeam: TeamUser[];
}

const ASSIGNABLE_ROLES: Role[] = [
  'ORG_ADMIN',
  'BUILDING_MANAGER',
  'ANALYST',
  'VIEWER',
];

export function TeamMembersTable({ initialTeam }: TeamMembersTableProps) {
  const [team, setTeam] = useState<TeamUser[]>(initialTeam);
  const [isInviteOpen, setIsInviteOpen] = useState(false);
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteName, setInviteName] = useState('');
  const [invitePassword, setInvitePassword] = useState('');
  const [inviteRole, setInviteRole] = useState<Role>('ANALYST');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const getRoleBadge = (role: Role) => {
    switch (role) {
      case 'SUPER_ADMIN':
        return 'bg-purple-500/10 text-purple-400 border-purple-500/20';
      case 'ORG_ADMIN':
        return 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20';
      case 'BUILDING_MANAGER':
        return 'bg-cyan-500/10 text-cyan-400 border-cyan-500/20';
      case 'ANALYST':
        return 'bg-amber-500/10 text-amber-400 border-amber-500/20';
      default:
        return 'bg-slate-800 text-slate-400 border-slate-700';
    }
  };

  const handleInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inviteEmail.trim() || !inviteName.trim()) return;

    setActionError(null);
    setIsSubmitting(true);

    const res = await inviteTeamUser({
      name: inviteName.trim(),
      email: inviteEmail.trim(),
      role: inviteRole,
      ...(invitePassword.trim() ? { password: invitePassword.trim() } : {}),
    });

    setIsSubmitting(false);

    if (res.error || !res.data) {
      setActionError(res.error || 'Failed to invite user');
      return;
    }

    setTeam((prev) => [...prev, res.data!]);
    setInviteEmail('');
    setInviteName('');
    setInvitePassword('');
    setIsInviteOpen(false);
  };

  const handleRoleChange = async (userId: string, newRole: Role) => {
    setActionError(null);
    const res = await updateTeamUserRole(userId, newRole);
    if (res.error || !res.data) {
      setActionError(res.error || 'Unable to update role');
      return;
    }
    setTeam((prev) => prev.map((u) => (u.id === userId ? res.data! : u)));
  };

  const handleToggleStatus = async (user: TeamUser) => {
    setActionError(null);
    const nextActive = user.status !== 'ACTIVE';
    const res = await updateTeamUserStatus(user.id, nextActive);
    if (res.error || !res.data) {
      setActionError(res.error || 'Unable to update account status');
      return;
    }
    setTeam((prev) => prev.map((u) => (u.id === user.id ? res.data! : u)));
  };

  return (
    <article className="rounded-2xl border border-slate-800/80 bg-slate-900/60 p-5 shadow-lg backdrop-blur-sm sm:p-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-slate-800/80 pb-4">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-purple-500/10 text-purple-400 ring-1 ring-purple-500/30">
              <Users className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-100">
                Team Access &amp; Role-Based Access Control (RBAC)
              </h3>
              <p className="text-xs text-slate-400">
                Operator accounts with scoped permissions (SUPER_ADMIN, ORG_ADMIN, ANALYST)
              </p>
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            setActionError(null);
            setIsInviteOpen(true);
          }}
          className="flex min-h-11 items-center justify-center gap-1.5 rounded-xl bg-emerald-500 px-4 py-2 text-xs font-semibold text-slate-950 transition-colors hover:bg-emerald-400 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
        >
          <UserPlus className="h-4 w-4" />
          <span>Invite Operator</span>
        </button>
      </div>

      {actionError && (
        <div className="mt-4 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2 text-xs font-medium text-rose-300">
          {actionError}
        </div>
      )}

      {/* Team Table */}
      <div className="mt-4 overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead>
            <tr className="border-b border-slate-800/80 text-[10px] uppercase tracking-wider text-slate-400">
              <th className="pb-3 font-semibold">User</th>
              <th className="pb-3 font-semibold">Role</th>
              <th className="pb-3 font-semibold">Status</th>
              <th className="pb-3 font-semibold">Last Active</th>
              <th className="pb-3 text-right font-semibold">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/60">
            {team.map((user) => (
              <tr key={user.id} className="transition-colors hover:bg-slate-950/40">
                <td className="py-3.5 pr-3">
                  <div className="flex items-center gap-2.5">
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-500/20 text-xs font-bold text-emerald-300">
                      {user.name.slice(0, 2).toUpperCase()}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-semibold text-slate-100">{user.name}</p>
                      <p className="truncate text-[11px] text-slate-400">{user.email}</p>
                    </div>
                  </div>
                </td>

                <td className="py-3.5 pr-3">
                  {user.role === 'SUPER_ADMIN' ? (
                    <span
                      className={cn(
                        'shrink-0 whitespace-nowrap rounded border px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider',
                        getRoleBadge(user.role)
                      )}
                    >
                      {user.role.replace(/_/g, ' ')}
                    </span>
                  ) : (
                    <select
                      aria-label={`Change role for ${user.name}`}
                      value={user.role}
                      onChange={(e) => handleRoleChange(user.id, e.target.value as Role)}
                      className={cn(
                        'rounded border bg-slate-950 px-2 py-1 text-[10px] font-bold uppercase tracking-wider focus:outline-none',
                        getRoleBadge(user.role)
                      )}
                    >
                      {ASSIGNABLE_ROLES.map((role) => (
                        <option key={role} value={role} className="bg-slate-900 text-slate-200">
                          {role.replace(/_/g, ' ')}
                        </option>
                      ))}
                    </select>
                  )}
                </td>

                <td className="py-3.5 pr-3">
                  <span
                    className={cn(
                      'shrink-0 whitespace-nowrap rounded px-1.5 py-0.5 text-[9px] font-semibold uppercase',
                      user.status === 'ACTIVE'
                        ? 'bg-emerald-500/10 text-emerald-400'
                        : user.status === 'SUSPENDED'
                          ? 'bg-rose-500/10 text-rose-400'
                          : 'bg-amber-500/10 text-amber-400'
                    )}
                  >
                    {user.status}
                  </span>
                </td>

                <td className="py-3.5 pr-3 font-mono text-[11px] text-slate-400">
                  {new Date(user.lastActiveAt).toLocaleDateString()}
                </td>

                <td className="py-3.5 text-right">
                  {user.role === 'SUPER_ADMIN' ? (
                    <span className="text-[11px] font-medium text-slate-400">Owner</span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => handleToggleStatus(user)}
                      className="rounded-lg border border-slate-800 bg-slate-950 px-2.5 py-1 text-[11px] font-medium text-slate-300 transition-colors hover:border-slate-700 hover:text-slate-100"
                    >
                      {user.status === 'ACTIVE' ? 'Suspend' : 'Activate'}
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Invite Modal */}
      {isInviteOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-md"
        >
          <div className="w-full max-w-md rounded-2xl border border-slate-800 bg-slate-900 p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <h4 className="text-sm font-bold text-slate-100">Invite Campus Operator</h4>
              <button
                type="button"
                onClick={() => setIsInviteOpen(false)}
                className="flex min-h-11 min-w-11 items-center justify-center rounded-xl text-slate-400 hover:text-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleInvite} className="mt-4 space-y-3.5 text-xs">
              <div>
                <label className="block font-semibold text-slate-200">Full Name *</label>
                <input
                  type="text"
                  required
                  minLength={2}
                  value={inviteName}
                  onChange={(e) => setInviteName(e.target.value)}
                  placeholder="e.g. Dr. Tanvir Ahmed"
                  className="mt-1 h-11 w-full rounded-xl border border-slate-800 bg-slate-950 px-3 text-sm text-slate-100 focus:border-emerald-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-200">Email Address *</label>
                <input
                  type="email"
                  required
                  value={inviteEmail}
                  onChange={(e) => setInviteEmail(e.target.value)}
                  placeholder="tanvir@dhaka-campus.edu.bd"
                  className="mt-1 h-11 w-full rounded-xl border border-slate-800 bg-slate-950 px-3 text-sm text-slate-100 focus:border-emerald-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-200">
                  Initial Password (optional, min 8 chars)
                </label>
                <input
                  type="password"
                  minLength={8}
                  value={invitePassword}
                  onChange={(e) => setInvitePassword(e.target.value)}
                  placeholder="Leave blank for random secure password"
                  className="mt-1 h-11 w-full rounded-xl border border-slate-800 bg-slate-950 px-3 text-sm text-slate-100 focus:border-emerald-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-200">Assigned Role</label>
                <select
                  value={inviteRole}
                  onChange={(e) => setInviteRole(e.target.value as Role)}
                  className="mt-1 h-11 w-full rounded-xl border border-slate-800 bg-slate-950 px-3 text-xs text-slate-100 focus:border-emerald-500 focus:outline-none"
                >
                  <option value="ANALYST">Analyst (Read-only Analytics &amp; Reports)</option>
                  <option value="BUILDING_MANAGER">Building Manager (Facility Scoped)</option>
                  <option value="ORG_ADMIN">Org Admin (Full Hierarchy &amp; Alert Rules)</option>
                  <option value="VIEWER">Viewer (Basic Summaries Only)</option>
                </select>
              </div>

              <div className="mt-5 flex justify-end gap-2 border-t border-slate-800 pt-3">
                <button
                  type="button"
                  onClick={() => setIsInviteOpen(false)}
                  className="min-h-11 rounded-xl border border-slate-800 bg-slate-950 px-4 py-2 text-slate-300"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="flex min-h-11 items-center gap-1.5 rounded-xl bg-emerald-500 px-5 py-2 font-semibold text-slate-950 hover:bg-emerald-400 disabled:opacity-60"
                >
                  {isSubmitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  <span>Send Invitation</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </article>
  );
}
