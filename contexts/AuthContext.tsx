import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { AUTH_CONFIG } from "../config/config";
import { authService, type AdminAccountSummary, type AuthGroup } from "../api/services/authService";
import {
  isPublicDemo,
  exitDemoMode,
  DEMO_GUEST_TOKEN,
  DEMO_ADMIN_PROFILE,
  DEMO_READONLY_PERMISSIONS,
} from "../src/utils/demoMode";

type AdminIdentity = {
  AdminID: string;
  AdminEmail: string;
  DisplayName?: string | null;
  CustomerID?: string | null;
  isDemo?: boolean;
};

type AuthContextType = {
  token: string | null;
  initialized: boolean;
  isAuthenticated: boolean;
  isDemo: boolean;
  permissions: string[];
  groups: AuthGroup[];
  admin: AdminIdentity | null;
  account: AdminAccountSummary | null;
  permissionsLoaded: boolean;
  can: (permissionId: string) => boolean;
  canAny: (permissionIds: string[]) => boolean;
  saveToken: (
    t: string,
    meta?: {
      permissions?: string[];
      groups?: AuthGroup[];
      admin?: AdminIdentity;
      account?: AdminAccountSummary | null;
      expiresAt?: string;
    }
  ) => void;
  removeToken: () => void;
  refreshPermissions: () => Promise<void>;
};

const AuthContext = createContext<AuthContextType>({
  token: null,
  initialized: false,
  isAuthenticated: false,
  isDemo: false,
  permissions: [],
  groups: [],
  admin: null,
  account: null,
  permissionsLoaded: false,
  can: () => false,
  canAny: () => false,
  saveToken: () => {},
  removeToken: () => {},
  refreshPermissions: async () => {},
});

function safeGetStorage(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

function safeSetStorage(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* ignore restricted browser storage */
  }
}

function safeRemoveStorage(key: string): void {
  try {
    localStorage.removeItem(key);
  } catch {
    /* ignore restricted browser storage */
  }
}

function readStoredExpiryMs(): number | null {
  const raw = safeGetStorage(AUTH_CONFIG.TOKEN_EXPIRES_KEY);
  if (!raw) return null;
  const ms = new Date(raw).getTime();
  return Number.isFinite(ms) ? ms : null;
}

function isStoredSessionExpired(): boolean {
  const expiresMs = readStoredExpiryMs();
  if (expiresMs === null) return false; // unknown expiry — let API enforce
  return expiresMs <= Date.now();
}

export const AuthProvider = ({ children }: { children: React.ReactNode }) => {
  const [token, setToken] = useState<string | null>(null);
  const [initialized, setInitialized] = useState<boolean>(false);
  const [permissions, setPermissions] = useState<string[]>([]);
  const [groups, setGroups] = useState<AuthGroup[]>([]);
  const [admin, setAdmin] = useState<AdminIdentity | null>(null);
  const [account, setAccount] = useState<AdminAccountSummary | null>(null);
  const [permissionsLoaded, setPermissionsLoaded] = useState(false);

  const clearMeta = useCallback(() => {
    setPermissions([]);
    setGroups([]);
    setAdmin(null);
    setAccount(null);
    setPermissionsLoaded(false);
  }, []);

  const removeToken = useCallback(() => {
    // VAPT-005: revoke the session token server-side too, not just the local copy, so a token
    // captured before logout can't keep working for the rest of its TTL.
    authService.logout();
    exitDemoMode();
    setToken(null);
    clearMeta();
    window.dispatchEvent(new Event("auth-changed"));
  }, [clearMeta]);

  const refreshPermissions = useCallback(async () => {
    const t = safeGetStorage(AUTH_CONFIG.TOKEN_KEY);
    if (!t) {
      clearMeta();
      return;
    }
    if (isStoredSessionExpired()) {
      removeToken();
      return;
    }
    if (t === DEMO_GUEST_TOKEN || isPublicDemo()) {
      setAdmin(DEMO_ADMIN_PROFILE);
      setAccount({
        CustomerID: 'demo-sandbox',
        Name: 'ANTITODE Demo Sandbox',
        Plan: 'pro',
        PlanStatus: 'active',
      });
      safeSetStorage('xyberah_active_admin_id', DEMO_ADMIN_PROFILE.AdminID);
      safeSetStorage('xyberah_current_admin', JSON.stringify(DEMO_ADMIN_PROFILE));
      setGroups([{ GroupId: 'demo', GroupName: 'Demo Visitors (Read Only)', Name: 'Demo Visitors (Read Only)' }]);
      setPermissions(DEMO_READONLY_PERMISSIONS);
      setPermissionsLoaded(true);
      return;
    }
    try {
      const me = await authService.me();
      setAdmin(me.admin);
      setAccount(me.account ?? null);
      if (me.admin?.AdminID) {
        safeSetStorage('xyberah_active_admin_id', me.admin.AdminID);
        safeSetStorage('xyberah_current_admin', JSON.stringify(me.admin));
      }
      setGroups(me.groups || []);
      setPermissions(me.permissions || []);
      setPermissionsLoaded(true);
    } catch (err) {
      console.warn("[AuthProvider] Failed to load /me", err);
      // Keep token; permissions empty until re-login if legacy token
      setPermissions([]);
      setGroups([]);
      setPermissionsLoaded(true);
    }
  }, [clearMeta, removeToken]);

  useEffect(() => {
    const stored = safeGetStorage(AUTH_CONFIG.TOKEN_KEY);
    if (stored) {
      if (isStoredSessionExpired()) {
        removeToken();
      } else {
        setToken(stored);
      }
    }
    setInitialized(true);
  }, [removeToken]);

  useEffect(() => {
    if (!initialized) return;
    if (token) {
      void refreshPermissions();
    } else {
      clearMeta();
    }
  }, [token, initialized, refreshPermissions, clearMeta]);

  // Proactively clear local session when expiresAt is reached
  useEffect(() => {
    if (!token) return;
    const expiresMs = readStoredExpiryMs();
    if (expiresMs === null) return;
    const delay = expiresMs - Date.now();
    if (delay <= 0) {
      removeToken();
      return;
    }
    const timer = window.setTimeout(() => {
      console.warn("[AuthProvider] Session TTL reached — clearing token");
      removeToken();
    }, delay);
    return () => window.clearTimeout(timer);
  }, [token, removeToken]);

  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key === AUTH_CONFIG.TOKEN_KEY) {
        setToken(e.newValue);
      }
    };

    const onAuthChange = () => {
      const t = safeGetStorage(AUTH_CONFIG.TOKEN_KEY);
      setToken(t);
    };

    window.addEventListener("storage", onStorage);
    window.addEventListener("auth-changed", onAuthChange);

    return () => {
      window.removeEventListener("storage", onStorage);
      window.removeEventListener("auth-changed", onAuthChange);
    };
  }, []);

  const saveToken = useCallback(
    (
      userToken: string,
      meta?: {
        permissions?: string[];
        groups?: AuthGroup[];
        admin?: AdminIdentity;
        account?: AdminAccountSummary | null;
        expiresAt?: string;
      }
    ) => {
      safeSetStorage(AUTH_CONFIG.TOKEN_KEY, userToken);
      if (meta?.expiresAt) {
        safeSetStorage(AUTH_CONFIG.TOKEN_EXPIRES_KEY, meta.expiresAt);
      } else {
        safeRemoveStorage(AUTH_CONFIG.TOKEN_EXPIRES_KEY);
      }
      setToken(userToken);
      setInitialized(true);
      if (meta?.permissions) setPermissions(meta.permissions);
      if (meta?.groups) setGroups(meta.groups);
      if (meta?.admin) {
        setAdmin(meta.admin);
        if (meta.admin.AdminID) {
          safeSetStorage('xyberah_active_admin_id', meta.admin.AdminID);
          safeSetStorage('xyberah_current_admin', JSON.stringify(meta.admin));
        }
      }
      if (meta?.account !== undefined) {
        setAccount(meta.account ?? null);
      }
      if (meta?.permissions) setPermissionsLoaded(true);
      window.dispatchEvent(new Event("auth-changed"));
    },
    []
  );

  const can = useCallback(
    (permissionId: string) => {
      if (isPublicDemo()) {
        const isMutation =
          permissionId.endsWith('.manage') ||
          permissionId.endsWith('.control') ||
          permissionId.endsWith('.delete') ||
          permissionId.endsWith('.create');
        if (isMutation) return false;
      }
      return permissions.includes(permissionId);
    },
    [permissions]
  );

  const canAny = useCallback(
    (permissionIds: string[]) =>
      permissionIds.some((p) => {
        if (isPublicDemo()) {
          const isMutation =
            p.endsWith('.manage') ||
            p.endsWith('.control') ||
            p.endsWith('.delete') ||
            p.endsWith('.create');
          if (isMutation) return false;
        }
        return permissions.includes(p);
      }),
    [permissions]
  );

  const value = useMemo(
    () => ({
      token,
      initialized,
      isAuthenticated: !!token,
      isDemo: token === DEMO_GUEST_TOKEN || isPublicDemo(),
      permissions,
      groups,
      admin,
      account,
      permissionsLoaded,
      can,
      canAny,
      saveToken,
      removeToken,
      refreshPermissions,
    }),
    [
      token,
      initialized,
      permissions,
      groups,
      admin,
      account,
      permissionsLoaded,
      can,
      canAny,
      saveToken,
      removeToken,
      refreshPermissions,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
};
