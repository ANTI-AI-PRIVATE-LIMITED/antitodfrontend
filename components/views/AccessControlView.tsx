import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Check,
  History,
  KeyRound,
  Loader2,
  Pencil,
  Plus,
  RefreshCw,
  Shield,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { isPublicDemo } from '../../src/utils/demoMode';
import {
  rbacService,
  type RbacAuditLog,
  type RbacGroup,
  type RbacPermission,
  type RbacUser,
} from '../../api/services/rbacService';
import { handleApiError } from '../../api/client';
import {
  DEMO_RBAC_GROUPS,
  DEMO_RBAC_PERMISSIONS,
  DEMO_RBAC_USERS,
} from '../../src/data/demo/governanceAndBilling';

type Tab = 'users' | 'groups' | 'permissions' | 'audit';

const MODULE_LABELS: Record<string, string> = {
  osm: 'Recon',
  ioc: 'IOC Manager',
  threat_intel: 'Threat Intelligence',
  infrastructure: 'Infrastructure',
  threat_map: 'Threat Map',
  integrations: 'Integrations',
  rbac: 'Access Control',
};

const moduleLabel = (m: string) => MODULE_LABELS[m] || m;

// Module scope on purpose: declared inside AccessControlView it was re-created on every keystroke,
// remounting the inputs and re-firing autoFocus on the Email field.
const ModalShell: React.FC<{
  title: string;
  onClose: () => void;
  children: React.ReactNode;
  footer: React.ReactNode;
  error?: string | null;
}> = ({
  title,
  onClose,
  children,
  footer,
  error,
}) => (
  <div className="fixed inset-0 z-[80] flex items-center justify-center bg-black/70 p-4" role="presentation" onClick={onClose}>
    <div
      role="dialog"
      className="w-full max-w-lg max-h-[85vh] flex flex-col rounded-xl border border-gray-700 bg-[#0b0d12] shadow-2xl"
      onClick={(e) => e.stopPropagation()}
    >
      <div className="flex items-center justify-between px-5 py-4 border-b border-gray-800">
        <h3 className="text-sm font-bold text-white tracking-wide">{title}</h3>
        <button type="button" onClick={onClose} className="p-1.5 rounded hover:bg-gray-800 text-gray-400 hover:text-white">
          <X size={16} />
        </button>
      </div>
      {error && (
        <div className="mx-5 mt-4 p-3 bg-red-950/60 border border-red-500/50 rounded-lg text-xs font-mono text-red-200 animate-shake">
          {error}
        </div>
      )}
      <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4 custom-scrollbar">{children}</div>
      <div className="flex justify-end gap-2 px-5 py-4 border-t border-gray-800">{footer}</div>
    </div>
  </div>
);

export const AccessControlView: React.FC<{ embedded?: boolean }> = ({ embedded = false }) => {
  const { can, refreshPermissions, admin } = useAuth();
  const demoMode = isPublicDemo();
  const isPlatform = !demoMode && !admin?.CustomerID;
  const canViewUsers = demoMode || can('rbac.users.manage');
  const canViewGroups = demoMode || can('rbac.groups.manage');
  const canManageUsers = !demoMode && can('rbac.users.manage');
  const canManageGroups = !demoMode && can('rbac.groups.manage');

  const [tab, setTab] = useState<Tab>(canViewUsers ? 'users' : canViewGroups ? 'groups' : 'permissions');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [permissions, setPermissions] = useState<RbacPermission[]>([]);
  const [groups, setGroups] = useState<RbacGroup[]>([]);
  const [users, setUsers] = useState<RbacUser[]>([]);
  const [userSearch, setUserSearch] = useState('');
  const userQuery = userSearch.trim().toLowerCase();
  const filteredUsers = userQuery ? users.filter(user =>
    user.AdminEmail.toLowerCase().includes(userQuery) ||
    user.groups.some(group => group.Name.toLowerCase().includes(userQuery))
  ) : users;
  const [auditLogs, setAuditLogs] = useState<RbacAuditLog[]>([]);
  const [auditTotal, setAuditTotal] = useState(0);
  const [auditTargetFilter, setAuditTargetFilter] = useState<'all' | 'rbac' | 'ticket'>('all');
  const [expandedAuditId, setExpandedAuditId] = useState<string | null>(null);

  // Modals
  const [showAddUser, setShowAddUser] = useState(false);
  const [showAddGroup, setShowAddGroup] = useState(false);
  const [editUser, setEditUser] = useState<RbacUser | null>(null);
  const [editGroup, setEditGroup] = useState<RbacGroup | null>(null);

  // Forms
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [selectedGroups, setSelectedGroups] = useState<string[]>([]);
  const [groupName, setGroupName] = useState('');
  const [groupDesc, setGroupDesc] = useState('');
  const [groupPerms, setGroupPerms] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);

  const flash = (msg: string) => {
    setSuccess(msg);
    setTimeout(() => setSuccess(null), 3000);
  };

  const load = useCallback(async () => {
    if (isPublicDemo()) {
      setError(null);
      setPermissions(DEMO_RBAC_PERMISSIONS);
      setGroups(DEMO_RBAC_GROUPS);
      setUsers(DEMO_RBAC_USERS);
      setAuditLogs([]);
      setAuditTotal(0);
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const tasks: Promise<unknown>[] = [
        rbacService.listPermissions(),
        rbacService.listGroups(),
        // The audit trail is platform-only on the backend; customer admins skip it
        isPlatform ? rbacService.listAuditLogs({ limit: 100 }) : Promise.resolve({ total: 0, logs: [] as RbacAuditLog[] }),
      ];
      if (canViewUsers) tasks.push(rbacService.listUsers());
      const [perms, grps, audit, usrs] = (await Promise.all(tasks)) as [
        RbacPermission[],
        RbacGroup[],
        { total: number; logs: RbacAuditLog[] },
        RbacUser[] | undefined,
      ];
      setPermissions(perms);
      setGroups(grps);
      setAuditLogs(audit.logs);
      setAuditTotal(audit.total);
      setUsers(usrs || []);
    } catch (e) {
      setError(handleApiError(e));
    } finally {
      setLoading(false);
    }
  }, [canViewUsers, isPlatform]);

  useEffect(() => {
    void load();
  }, [load]);

  const permsByModule = useMemo(() => {
    const map = new Map<string, RbacPermission[]>();
    for (const p of permissions) {
      const list = map.get(p.Module) || [];
      list.push(p);
      map.set(p.Module, list);
    }
    return [...map.entries()].sort((a, b) => moduleLabel(a[0]).localeCompare(moduleLabel(b[0])));
  }, [permissions]);

  const resetUserForm = () => {
    setEmail('');
    setPassword('');
    setSelectedGroups([]);
  };

  const openAddUser = () => {
    resetUserForm();
    setShowAddUser(true);
    setError(null);
  };

  const openEditUser = (u: RbacUser) => {
    setEditUser(u);
    setSelectedGroups(u.groups.map((g) => g.GroupId));
    setPassword('');
    setError(null);
  };

  const openAddGroup = () => {
    setGroupName('');
    setGroupDesc('');
    setGroupPerms([]);
    setShowAddGroup(true);
    setError(null);
  };

  const openEditGroup = (g: RbacGroup) => {
    setEditGroup(g);
    setGroupName(g.Name);
    setGroupDesc(g.Description || '');
    setGroupPerms([...g.permissionIds]);
    setError(null);
  };

  const isWeakPassword = (pw: string) => {
    if (pw.length < 12) return true;
    if (!/[A-Z]/.test(pw)) return true;
    if (!/[a-z]/.test(pw)) return true;
    if (!/[0-9]/.test(pw)) return true;
    if (!/[^A-Za-z0-9]/.test(pw)) return true;
    return false;
  };

  const submitCreateUser = async () => {
    if (!email.trim() || !password) {
      setError('Email and password are required.');
      return;
    }
    if (isWeakPassword(password)) {
      setError('Password does not meet requirements: at least 12 characters with upper case, lower case, number and symbol.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await rbacService.createUser({
        AdminEmail: email.trim(),
        AdminPassword: password,
        groupIds: selectedGroups,
      });
      setShowAddUser(false);
      resetUserForm();
      flash('User created');
      await load();
    } catch (e) {
      setError(handleApiError(e));
    } finally {
      setSaving(false);
    }
  };

  const submitEditUser = async () => {
    if (!editUser) return;
    if (password && isWeakPassword(password)) {
      setError('Password does not meet requirements: at least 12 characters with upper case, lower case, number and symbol.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await rbacService.updateUser(editUser.AdminID, {
        groupIds: selectedGroups,
        ...(password ? { AdminPassword: password } : {}),
      });
      setEditUser(null);
      flash('User updated');
      await load();
      await refreshPermissions();
    } catch (e) {
      setError(handleApiError(e));
    } finally {
      setSaving(false);
    }
  };

  const [confirmRemoveId, setConfirmRemoveId] = useState<string | null>(null);
  const removeUser = async (u: RbacUser) => {
    if (!canManageUsers) return;
    if (confirmRemoveId !== u.AdminID) {
      setConfirmRemoveId(u.AdminID);
      return;
    }
    setConfirmRemoveId(null);
    try {
      const r = await rbacService.deleteUser(u.AdminID);
      flash(r.removed ? 'User removed' : 'User deactivated');
      await load();
    } catch (e) {
      setError(handleApiError(e));
    }
  };

  const toggleActive = async (u: RbacUser) => {
    try {
      await rbacService.updateUser(u.AdminID, { IsActive: !u.IsActive });
      flash(u.IsActive ? 'User deactivated' : 'User activated');
      await load();
    } catch (e) {
      setError(handleApiError(e));
    }
  };

  const submitCreateGroup = async () => {
    if (!groupName.trim()) {
      setError('Group name is required.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await rbacService.createGroup({
        Name: groupName.trim(),
        Description: groupDesc.trim(),
        permissionIds: groupPerms,
      });
      setShowAddGroup(false);
      flash('Group created');
      await load();
    } catch (e) {
      setError(handleApiError(e));
    } finally {
      setSaving(false);
    }
  };

  const submitEditGroup = async () => {
    if (!editGroup) return;
    if (!groupName.trim()) {
      setError('Group name is required.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await rbacService.updateGroup(editGroup.GroupId, {
        Name: groupName.trim(),
        Description: groupDesc.trim(),
        permissionIds: groupPerms,
      });
      setEditGroup(null);
      flash('Group updated');
      await load();
      await refreshPermissions();
    } catch (e) {
      setError(handleApiError(e));
    } finally {
      setSaving(false);
    }
  };

  const toggleGroupSel = (id: string) => {
    setSelectedGroups((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const togglePerm = (id: string) => {
    setGroupPerms((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  if (!canViewUsers && !canViewGroups) {
    return (
      <div className="h-[calc(100vh-70px)] flex items-center justify-center text-gray-500 text-sm">
        You don’t have permission to manage access.
      </div>
    );
  }

  const permPicker = (
    <div className="space-y-4 max-h-64 overflow-y-auto border border-gray-800 rounded-lg p-3 bg-black/40 custom-scrollbar">
      {permsByModule.map(([mod, list]) => (
        <div key={mod}>
          <div className="text-[11px] font-semibold text-accent/90 mb-2 tracking-wide">{moduleLabel(mod)}</div>
          <div className="space-y-1.5">
            {list.map((p) => (
              <label key={p.PermissionId} className="flex items-start gap-2 text-xs text-gray-300 cursor-pointer hover:text-white">
                <input
                  type="checkbox"
                  className="mt-0.5 accent-accent"
                  checked={groupPerms.includes(p.PermissionId)}
                  onChange={() => togglePerm(p.PermissionId)}
                />
                <span>{p.Description}</span>
              </label>
            ))}
          </div>
        </div>
      ))}
    </div>
  );

  return (
    <div
      className={`${
        embedded
          ? 'min-h-[420px] rounded-xl border border-gray-800/80'
          : 'h-full overflow-hidden'
      } bg-cyber-grid flex flex-col`}
    >
      {/* Header — matches IOC / System Guide style */}
      <div className="p-4 sm:p-6 border-b border-gray-800 bg-black/40 backdrop-blur-sm shrink-0 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 sm:gap-4">
        <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
          <div className="p-2 sm:p-2.5 rounded-lg border border-accent/30 bg-accent/10 text-accent shrink-0">
            <KeyRound size={20} className="sm:hidden" />
            <KeyRound size={22} className="hidden sm:block" />
          </div>
          <div className="min-w-0">
            <h2 className="text-lg sm:text-xl font-bold text-white font-cyber flex items-center gap-2.5 flex-wrap">
              <span className="whitespace-nowrap">
                Access control
              </span>
              {demoMode && (
                <span className="text-[10px] font-mono uppercase tracking-wider px-2 py-0.5 rounded border border-sky-500/40 bg-sky-500/10 text-sky-300 font-sans whitespace-nowrap">
                  DEMO SANDBOX
                </span>
              )}
            </h2>
            <p className="text-xs text-gray-500 mt-0.5">Manage who can sign in, what they can do, and review every access change</p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => void load()}
          className="self-start sm:self-auto shrink-0 px-3 py-1.5 bg-gray-800 hover:bg-gray-700 rounded text-gray-400 hover:text-white text-xs font-bold flex items-center gap-2"
        >
          <RefreshCw size={14} className={loading ? 'animate-spin' : ''} /> Refresh
        </button>
      </div>

      {/* Tabs + primary actions */}
      <div className="px-4 sm:px-6 border-b border-gray-800 bg-gray-900/30 flex flex-wrap items-center justify-between gap-2 sm:gap-4 shrink-0">
        <div className="flex gap-1 overflow-x-auto custom-scrollbar">
          {canViewUsers && (
            <button
              type="button"
              aria-pressed={tab === 'users'} onClick={() => setTab('users')}
              className={`px-4 py-3 text-xs font-bold border-b-2 flex items-center gap-1.5 ${
                tab === 'users' ? 'border-accent text-white' : 'border-transparent text-gray-500 hover:text-gray-300'
              }`}
            >
              <Users size={13} /> Users
            </button>
          )}
          {canViewGroups && (
            <button
              type="button"
              aria-pressed={tab === 'groups'} onClick={() => setTab('groups')}
              className={`px-4 py-3 text-xs font-bold border-b-2 flex items-center gap-1.5 ${
                tab === 'groups' ? 'border-accent text-white' : 'border-transparent text-gray-500 hover:text-gray-300'
              }`}
            >
              <Shield size={13} /> Groups
            </button>
          )}
          <button
            type="button"
            aria-pressed={tab === 'permissions'} onClick={() => setTab('permissions')}
            className={`px-4 py-3 text-xs font-bold border-b-2 ${
              tab === 'permissions' ? 'border-accent text-white' : 'border-transparent text-gray-500 hover:text-gray-300'
            }`}
          >
            Permissions
          </button>
          {isPlatform && (
          <button
            type="button"
            aria-pressed={tab === 'audit'} onClick={() => setTab('audit')}
            className={`px-4 py-3 text-xs font-bold border-b-2 flex items-center gap-1.5 ${
              tab === 'audit' ? 'border-accent text-white' : 'border-transparent text-gray-500 hover:text-gray-300'
            }`}
          >
            <History size={13} /> Audit trail
          </button>
          )}
        </div>

        <div className="flex gap-2 py-2 shrink-0">
          {tab === 'users' && (canManageUsers || demoMode) && (
            <button
              type="button"
              onClick={() => { if (canManageUsers) openAddUser(); }}
              disabled={!canManageUsers}
              title={!canManageUsers ? 'Read-only in Demo Mode: sign in to create or edit users' : undefined}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 border ${
                canManageUsers
                  ? 'bg-accent/15 border-accent/40 text-accent hover:bg-accent/25'
                  : 'bg-gray-800/60 border-gray-700 text-gray-500 cursor-not-allowed'
              }`}
            >
              <Plus size={14} /> Add user
            </button>
          )}
          {tab === 'groups' && (canManageGroups || demoMode) && (
            <button
              type="button"
              onClick={() => { if (canManageGroups) openAddGroup(); }}
              disabled={!canManageGroups}
              title={!canManageGroups ? 'Read-only in Demo Mode: sign in to create or edit groups' : undefined}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 border ${
                canManageGroups
                  ? 'bg-accent/15 border-accent/40 text-accent hover:bg-accent/25'
                  : 'bg-gray-800/60 border-gray-700 text-gray-500 cursor-not-allowed'
              }`}
            >
              <Plus size={14} /> Add group
            </button>
          )}
        </div>
      </div>

      {demoMode && (
        <div
          data-testid="access-control-demo-banner"
          className="mx-6 mt-3 px-4 py-2.5 rounded-lg text-xs border border-sky-800/50 bg-sky-950/25 text-sky-200 font-mono"
        >
          Public Demo Sandbox — showing sample RBAC users, role groups, and built-in platform permissions in read-only mode.
        </div>
      )}

      {(error || success) && (
        <div
          className={`mx-6 mt-3 px-3 py-2 rounded-lg text-xs border ${
            error
              ? 'bg-red-900/20 border-red-500/40 text-red-300'
              : 'bg-green-900/20 border-green-500/40 text-green-300'
          }`}
        >
          {error || success}
        </div>
      )}

      <div className="flex-1 overflow-auto p-6 custom-scrollbar">
        {loading ? (
          <div className="flex items-center justify-center py-24 text-gray-500 gap-2 text-sm">
            <Loader2 className="animate-spin" size={18} /> Loading…
          </div>
        ) : tab === 'users' && canViewUsers ? (
          <div className="border border-gray-800 rounded-lg overflow-x-auto bg-black/30 at-scroll-fade-x">
            <div className="server-search">
              <input type="search" value={userSearch} onChange={event => setUserSearch(event.target.value)}
                placeholder="Search email or group" aria-label="Search users by email or group" />
              <span role="status">{filteredUsers.length} of {users.length}</span>
            </div>
            <table data-records="AccessControl" className="w-full text-left text-sm">
              <thead className="bg-gray-900/80 text-[10px] uppercase tracking-wider text-gray-500 border-b border-gray-800">
                <tr>
                  <th className="px-4 py-3 font-semibold">Email</th>
                  <th className="px-4 py-3 font-semibold">Groups</th>
                  <th className="px-4 py-3 font-semibold w-24">Status</th>
                  <th className="px-4 py-3 font-semibold w-36 text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {users.length === 0 && (
                  <tr>
                    <td colSpan={4} className="px-4 py-10 text-center text-gray-500 text-xs">
                      No users yet. Click <strong className="text-gray-300">Add user</strong> to create one.
                    </td>
                  </tr>
                )}
                {users.length > 0 && !filteredUsers.length &&
                  <tr><td colSpan={4}><div className="record-empty">No matching users
                    <button className="at-btn at-btn-secondary" onClick={() => setUserSearch('')}>Clear search</button>
                  </div></td></tr>}
                {filteredUsers.map((u) => (
                  <tr key={u.AdminID} className="border-b border-gray-800/80 hover:bg-white/[0.02]">
                    <td data-field="Email" className="px-4 py-3 text-white">{u.AdminEmail}</td>
                    <td data-field="Groups" className="px-4 py-3 text-gray-400 text-xs">
                      {u.groups.length ? u.groups.map((g) => g.Name).join(', ') : '—'}
                    </td>
                    <td data-field="Status" className="px-4 py-3">
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded border ${
                          u.IsActive
                            ? 'text-green-400 border-green-500/30 bg-green-900/20'
                            : 'text-gray-500 border-gray-600 bg-gray-800/50'
                        }`}
                      >
                        {u.IsActive ? 'Active' : 'Inactive'}
                      </span>
                    </td>
                    <td data-field="Actions" className="px-4 py-3 text-right space-x-2">
                      <button
                        type="button"
                        onClick={() => { if (canManageUsers) openEditUser(u); }}
                        disabled={!canManageUsers}
                        title={!canManageUsers ? 'Read-only in Demo Mode' : undefined}
                        className={`inline-flex items-center gap-1 text-xs ${
                          canManageUsers ? 'text-gray-400 hover:text-accent' : 'text-gray-600 cursor-not-allowed'
                        }`}
                      >
                        <Pencil size={12} /> Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => { if (canManageUsers) void toggleActive(u); }}
                        disabled={!canManageUsers}
                        title={!canManageUsers ? 'Read-only in Demo Mode' : undefined}
                        className={`text-xs ${
                          canManageUsers ? 'text-gray-500 hover:text-white' : 'text-gray-600 cursor-not-allowed'
                        }`}
                      >
                        {u.IsActive ? 'Disable' : 'Enable'}
                      </button>
                      <button
                        type="button"
                        onClick={() => { if (canManageUsers) void removeUser(u); }}
                        onBlur={() => setConfirmRemoveId((id) => (id === u.AdminID ? null : id))}
                        disabled={!canManageUsers}
                        title={!canManageUsers ? 'Read-only in Demo Mode' : undefined}
                        className={`text-xs ${
                          canManageUsers ? 'text-red-400 hover:text-red-300' : 'text-gray-600 cursor-not-allowed'
                        }`}
                      >
                        {confirmRemoveId === u.AdminID ? 'Click again to remove' : 'Remove'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : tab === 'groups' && canViewGroups ? (
          <div className="border border-gray-800 rounded-lg overflow-x-auto bg-black/30 at-scroll-fade-x">
            <table data-records="AccessControl" className="w-full text-left text-sm">
              <thead className="bg-gray-900/80 text-[10px] uppercase tracking-wider text-gray-500 border-b border-gray-800">
                <tr>
                  <th className="px-4 py-3 font-semibold">Group</th>
                  <th className="px-4 py-3 font-semibold">Description</th>
                  <th className="px-4 py-3 font-semibold w-28">Access rights</th>
                  <th className="px-4 py-3 font-semibold w-24 text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {groups.map((g) => (
                  <tr key={g.GroupId} className="border-b border-gray-800/80 hover:bg-white/[0.02]">
                    <td data-field="Group" className="px-4 py-3 text-white font-medium">{g.Name}</td>
                    <td data-field="Description" className="px-4 py-3 text-gray-400 text-xs">{g.Description || '—'}</td>
                    <td data-field="Access rights" className="px-4 py-3 text-gray-500 text-xs">{g.permissionIds.length}</td>
                    <td data-field="Actions" className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => { if (canManageGroups) openEditGroup(g); }}
                        disabled={!canManageGroups}
                        title={!canManageGroups ? 'Read-only in Demo Mode' : undefined}
                        className={`inline-flex items-center gap-1 text-xs ${
                          canManageGroups ? 'text-gray-400 hover:text-accent' : 'text-gray-600 cursor-not-allowed'
                        }`}
                      >
                        <Pencil size={12} /> Edit
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : tab === 'permissions' ? (
          <div className="space-y-6 max-w-3xl">
            <p className="text-xs text-gray-500">
              These are the built-in access rights used by the platform. You assign them through{' '}
              <button type="button" className="text-accent hover:underline" onClick={() => canViewGroups && setTab('groups')}>
                Groups
              </button>
              — they aren’t created one-by-one.
            </p>
            {permsByModule.map(([mod, list]) => (
              <div key={mod}>
                <h3 className="text-sm font-bold text-white mb-2 pl-2 border-l-2 border-accent">{moduleLabel(mod)}</h3>
                <ul className="space-y-1.5 ml-3">
                  {list.map((p) => (
                    <li key={p.PermissionId} className="text-sm text-gray-400 flex items-start gap-2">
                      <Check size={14} className="text-gray-600 mt-0.5 shrink-0" />
                      {p.Description}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        ) : (
          <div className="border border-gray-800 rounded-lg overflow-x-auto bg-black/30 at-scroll-fade-x">
            <div className="px-4 py-3 border-b border-gray-800 bg-gray-900/50 flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs text-gray-500">
                Every create/update on users, groups, and support tickets is recorded here. Secrets and passwords are never stored.
              </p>
              <div className="flex items-center gap-2">
                {(['all', 'rbac', 'ticket'] as const).map((filterId) => (
                  <button
                    key={filterId}
                    type="button"
                    onClick={() => setAuditTargetFilter(filterId)}
                    className={`px-2 py-0.5 rounded text-[10px] font-mono border ${
                      auditTargetFilter === filterId
                        ? 'border-accent/50 bg-accent/15 text-accent'
                        : 'border-gray-700 text-gray-400 hover:text-white'
                    }`}
                  >
                    {filterId === 'all' ? 'All' : filterId === 'rbac' ? 'Users & Groups' : 'Tickets'}
                  </button>
                ))}
                <span className="text-[10px] uppercase tracking-wider text-gray-600">{auditTotal} events</span>
              </div>
            </div>
            <table data-records="AccessControl" className="w-full text-left text-sm">
              <thead className="bg-gray-900/80 text-[10px] uppercase tracking-wider text-gray-500 border-b border-gray-800">
                <tr>
                  <th className="px-4 py-3 font-semibold w-44">When</th>
                  <th className="px-4 py-3 font-semibold w-28">Action</th>
                  <th className="px-4 py-3 font-semibold">Actor</th>
                  <th className="px-4 py-3 font-semibold">Target</th>
                  <th className="px-4 py-3 font-semibold">Summary</th>
                </tr>
              </thead>
              <tbody>
                {auditLogs.filter((l) =>
                  auditTargetFilter === 'all'
                    ? true
                    : auditTargetFilter === 'ticket'
                      ? l.TargetType === 'ticket'
                      : l.TargetType === 'user' || l.TargetType === 'group'
                ).length === 0 && (
                  <tr>
                    <td colSpan={5} className="px-4 py-10 text-center text-gray-500 text-xs">
                      No matching audit events yet.
                    </td>
                  </tr>
                )}
                {auditLogs
                  .filter((l) =>
                    auditTargetFilter === 'all'
                      ? true
                      : auditTargetFilter === 'ticket'
                        ? l.TargetType === 'ticket'
                        : l.TargetType === 'user' || l.TargetType === 'group'
                  )
                  .map((log) => {
                  const open = expandedAuditId === log.AuditId;
                  return (
                    <React.Fragment key={log.AuditId}>
                      <tr
                        className="border-b border-gray-800/80 hover:bg-white/[0.02] cursor-pointer"
                        onClick={() => setExpandedAuditId(open ? null : log.AuditId)}
                      >
                        <td data-field="When" className="px-4 py-3 text-gray-400 text-xs whitespace-nowrap">
                          {log.createdAt ? new Date(log.createdAt).toLocaleString() : '—'}
                        </td>
                        <td data-field="Action" className="px-4 py-3">
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded border border-gray-700 text-accent bg-accent/10">
                            {log.Action}
                          </span>
                        </td>
                        <td data-field="Actor" className="px-4 py-3 text-gray-300 text-xs">{log.ActorEmail}</td>
                        <td data-field="Target" className="px-4 py-3 text-white text-xs">
                          <span className="text-gray-500 mr-1">{log.TargetType}</span>
                          {log.TargetLabel || log.TargetId}
                        </td>
                        <td data-field="Summary" className="px-4 py-3 text-gray-400 text-xs">{log.Summary}</td>
                      </tr>
                      {open && (
                        <tr className="border-b border-gray-800/80 bg-black/40">
                          <td colSpan={5} className="px-4 py-3">
                            <div className="grid md:grid-cols-2 gap-3 text-[11px]">
                              <div>
                                <div className="text-gray-500 mb-1 font-semibold uppercase tracking-wider">Before</div>
                                <pre className="whitespace-pre-wrap break-all text-gray-400 bg-black/50 border border-gray-800 rounded p-2 max-h-48 overflow-auto custom-scrollbar">
                                  {log.Before ? JSON.stringify(log.Before, null, 2) : '—'}
                                </pre>
                              </div>
                              <div>
                                <div className="text-gray-500 mb-1 font-semibold uppercase tracking-wider">After</div>
                                <pre className="whitespace-pre-wrap break-all text-gray-400 bg-black/50 border border-gray-800 rounded p-2 max-h-48 overflow-auto custom-scrollbar">
                                  {log.After ? JSON.stringify(log.After, null, 2) : '—'}
                                </pre>
                              </div>
                            </div>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Add user */}
      {showAddUser && (
        <ModalShell
          error={error}
          title="Add user"
          onClose={() => setShowAddUser(false)}
          footer={
            <>
              <button type="button" onClick={() => setShowAddUser(false)} className="px-3 py-1.5 rounded-lg bg-gray-800 text-gray-300 text-xs">
                Cancel
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => void submitCreateUser()}
                className="px-3 py-1.5 rounded-lg bg-accent/20 border border-accent/40 text-accent text-xs font-bold disabled:opacity-50 flex items-center gap-1.5"
              >
                {saving && <Loader2 size={12} className="animate-spin" />} Create user
              </button>
            </>
          }
        >
          <label className="block space-y-1">
            <span className="text-[10px] uppercase tracking-wider text-gray-500">Email</span>
            <input
              autoFocus
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@company.com"
              className="w-full bg-black/60 border border-gray-700 rounded-lg px-3 py-2 text-sm text-white placeholder:text-gray-600 focus:border-accent/50 focus:outline-none"
            />
          </label>
          <label className="block space-y-1">
            <span className="text-[10px] uppercase tracking-wider text-gray-500">Password</span>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••••••"
              className="w-full bg-black/60 border border-gray-700 rounded-lg px-3 py-2 text-sm text-white placeholder:text-gray-600 focus:border-accent/50 focus:outline-none font-mono"
            />
            <p className="text-[11px] text-gray-400 font-mono pt-1">
              Password rule: at least 12 characters with upper case, lower case, number and symbol.
            </p>
          </label>
          <div className="space-y-2">
            <span className="text-[10px] uppercase tracking-wider text-gray-500">Groups</span>
            <div className="flex flex-wrap gap-2">
              {groups.map((g) => (
                <label
                  key={g.GroupId}
                  className={`text-xs px-2.5 py-1.5 rounded-lg border cursor-pointer ${
                    selectedGroups.includes(g.GroupId)
                      ? 'border-accent/50 bg-accent/10 text-accent'
                      : 'border-gray-700 text-gray-400 hover:border-gray-500'
                  }`}
                >
                  <input
                    type="checkbox"
                    className="sr-only"
                    checked={selectedGroups.includes(g.GroupId)}
                    onChange={() => toggleGroupSel(g.GroupId)}
                  />
                  {g.Name}
                </label>
              ))}
            </div>
          </div>
        </ModalShell>
      )}

      {/* Edit user */}
      {editUser && (
        <ModalShell
          error={error}
          title={`Edit ${editUser.AdminEmail}`}
          onClose={() => setEditUser(null)}
          footer={
            <>
              <button type="button" onClick={() => setEditUser(null)} className="px-3 py-1.5 rounded-lg bg-gray-800 text-gray-300 text-xs">
                Cancel
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => void submitEditUser()}
                className="px-3 py-1.5 rounded-lg bg-accent/20 border border-accent/40 text-accent text-xs font-bold disabled:opacity-50 flex items-center gap-1.5"
              >
                {saving && <Loader2 size={12} className="animate-spin" />} Save
              </button>
            </>
          }
        >
          <label className="block space-y-1">
            <span className="text-[10px] uppercase tracking-wider text-gray-500">New password (optional)</span>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Leave blank to keep current"
              className="w-full bg-black/60 border border-gray-700 rounded-lg px-3 py-2 text-sm text-white placeholder:text-gray-600 focus:border-accent/50 focus:outline-none font-mono"
            />
            <p className="text-[11px] text-gray-400 font-mono pt-1">
              Password rule: at least 12 characters with upper case, lower case, number and symbol.
            </p>
          </label>
          <div className="space-y-2">
            <span className="text-[10px] uppercase tracking-wider text-gray-500">Groups</span>
            <div className="flex flex-wrap gap-2">
              {groups.map((g) => (
                <label
                  key={g.GroupId}
                  className={`text-xs px-2.5 py-1.5 rounded-lg border cursor-pointer ${
                    selectedGroups.includes(g.GroupId)
                      ? 'border-accent/50 bg-accent/10 text-accent'
                      : 'border-gray-700 text-gray-400 hover:border-gray-500'
                  }`}
                >
                  <input
                    type="checkbox"
                    className="sr-only"
                    checked={selectedGroups.includes(g.GroupId)}
                    onChange={() => toggleGroupSel(g.GroupId)}
                  />
                  {g.Name}
                </label>
              ))}
            </div>
          </div>
        </ModalShell>
      )}

      {/* Add group */}
      {showAddGroup && (
        <ModalShell
          error={error}
          title="Add group"
          onClose={() => setShowAddGroup(false)}
          footer={
            <>
              <button type="button" onClick={() => setShowAddGroup(false)} className="px-3 py-1.5 rounded-lg bg-gray-800 text-gray-300 text-xs">
                Cancel
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => void submitCreateGroup()}
                className="px-3 py-1.5 rounded-lg bg-accent/20 border border-accent/40 text-accent text-xs font-bold disabled:opacity-50 flex items-center gap-1.5"
              >
                {saving && <Loader2 size={12} className="animate-spin" />} Create group
              </button>
            </>
          }
        >
          <label className="block space-y-1">
            <span className="text-[10px] uppercase tracking-wider text-gray-500">Name</span>
            <input
              autoFocus
              value={groupName}
              onChange={(e) => setGroupName(e.target.value)}
              placeholder="e.g. SOC Analysts"
              className="w-full bg-black/60 border border-gray-700 rounded-lg px-3 py-2 text-sm text-white placeholder:text-gray-600 focus:border-accent/50 focus:outline-none"
            />
          </label>
          <label className="block space-y-1">
            <span className="text-[10px] uppercase tracking-wider text-gray-500">Description</span>
            <input
              value={groupDesc}
              onChange={(e) => setGroupDesc(e.target.value)}
              placeholder="Short summary"
              className="w-full bg-black/60 border border-gray-700 rounded-lg px-3 py-2 text-sm text-white placeholder:text-gray-600 focus:border-accent/50 focus:outline-none"
            />
          </label>
          <div className="space-y-2">
            <span className="text-[10px] uppercase tracking-wider text-gray-500">Access rights</span>
            {permPicker}
          </div>
        </ModalShell>
      )}

      {/* Edit group */}
      {editGroup && (
        <ModalShell
          error={error}
          title={`Edit group · ${editGroup.Name}`}
          onClose={() => setEditGroup(null)}
          footer={
            <>
              <button type="button" onClick={() => setEditGroup(null)} className="px-3 py-1.5 rounded-lg bg-gray-800 text-gray-300 text-xs">
                Cancel
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => void submitEditGroup()}
                className="px-3 py-1.5 rounded-lg bg-accent/20 border border-accent/40 text-accent text-xs font-bold disabled:opacity-50 flex items-center gap-1.5"
              >
                {saving && <Loader2 size={12} className="animate-spin" />} Save
              </button>
            </>
          }
        >
          <label className="block space-y-1">
            <span className="text-[10px] uppercase tracking-wider text-gray-500">Name</span>
            <input
              value={groupName}
              onChange={(e) => setGroupName(e.target.value)}
              className="w-full bg-black/60 border border-gray-700 rounded-lg px-3 py-2 text-sm text-white focus:border-accent/50 focus:outline-none"
            />
          </label>
          <label className="block space-y-1">
            <span className="text-[10px] uppercase tracking-wider text-gray-500">Description</span>
            <input
              value={groupDesc}
              onChange={(e) => setGroupDesc(e.target.value)}
              className="w-full bg-black/60 border border-gray-700 rounded-lg px-3 py-2 text-sm text-white focus:border-accent/50 focus:outline-none"
            />
          </label>
          <div className="space-y-2">
            <span className="text-[10px] uppercase tracking-wider text-gray-500">Access rights</span>
            {permPicker}
          </div>
        </ModalShell>
      )}
    </div>
  );
};
