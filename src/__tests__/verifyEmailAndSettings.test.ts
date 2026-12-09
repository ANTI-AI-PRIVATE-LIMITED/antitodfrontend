import { afterEach, describe, expect, it, spyOn } from 'bun:test';
import fs from 'fs';
import path from 'path';
import api from '../../api/client';
import { authService } from '../../api/services/authService';
import { API_ENDPOINTS } from '../../config/config';

const readRel = (rel: string): string =>
  fs.readFileSync(path.resolve(process.cwd(), rel), 'utf-8');

describe('BUG-044 & BUG-045: Email Re-Verification Reload State & Account Profile Editing', () => {
  const spies: Array<{ mockRestore: () => void }> = [];

  afterEach(() => {
    while (spies.length) {
      spies.pop()?.mockRestore();
    }
  });

  it('authService.verifyEmail preserves alreadyVerified and AdminEmail fields from backend', async () => {
    const postSpy = spyOn(api, 'post').mockResolvedValue({
      data: {
        message: 'Your email is already verified. You can log in now.',
        AdminEmail: 'qa@company.test',
        alreadyVerified: true,
      },
    } as any);
    spies.push(postSpy);

    const res = await authService.verifyEmail('sample-token-123');
    expect(postSpy).toHaveBeenCalledWith(API_ENDPOINTS.ADMIN_VERIFY_EMAIL, { token: 'sample-token-123' });
    expect(res.alreadyVerified).toBe(true);
    expect(res.AdminEmail).toBe('qa@company.test');
  });

  it('authService.updateProfile sends PATCH /AdminRoutes/me with DisplayName and AccountName', async () => {
    const patchSpy = spyOn(api, 'patch').mockResolvedValue({
      data: {
        message: 'Account details updated.',
        admin: { AdminID: 'adm-1', AdminEmail: 'qa@company.test', DisplayName: 'QA Owner', CustomerID: 'cust-1' },
        account: { CustomerID: 'cust-1', Name: 'QA Corp', Plan: 'pro', PlanStatus: 'active' },
      },
    } as any);
    spies.push(patchSpy);

    const res = await authService.updateProfile({ DisplayName: 'QA Owner', AccountName: 'QA Corp' });
    expect(patchSpy).toHaveBeenCalledWith(API_ENDPOINTS.ADMIN_ME, {
      DisplayName: 'QA Owner',
      AccountName: 'QA Corp',
    });
    expect(res.admin.DisplayName).toBe('QA Owner');
    expect(res.account?.Name).toBe('QA Corp');
  });

  it('VerifyEmailView handles already-verified state cleanly on reload and rate-limit fallback without false expired error', () => {
    const src = readRel('components/views/VerifyEmailView.tsx');
    expect(src).toContain("'already-verified'");
    expect(src).toContain('res?.alreadyVerified');
    expect(src).toContain('Email Already Verified');
    expect(src).toContain('err?.response?.status === 429');
    expect(src).toContain('sessionStorage.setItem');
  });

  it('SettingsView exposes editable Display Name and permission-gated Organization Name while guarding demo mutations', () => {
    const src = readRel('components/views/SettingsView.tsx');
    expect(src).toContain('authService.updateProfile');
    expect(src).toContain('refreshPermissions()');
    expect(src).toContain("can('rbac.users.manage')");
    expect(src).toContain('settings-display-name');
    expect(src).toContain('settings-account-name');
    expect(src).toContain('isPublicDemo()');
    expect(src).toContain('changePassword');
  });

  it('AuthContext, LoginView, and Header wire DisplayName and account summary across login and reload', () => {
    const authCtx = readRel('contexts/AuthContext.tsx');
    const loginSrc = readRel('components/views/LoginView.tsx');
    const headerSrc = readRel('src/components/layout/Header.tsx');

    expect(authCtx).toContain('setAccount(me.account ?? null)');
    expect(loginSrc).toContain('account: response.account');
    expect(headerSrc).toContain('admin?.DisplayName?.trim() || admin?.AdminEmail');
  });

  it('VerifyEmailView renders the onboardingBookingUrl scheduling link returned by verifyEmail', () => {
    const authServiceSrc = readRel('api/services/authService.ts');
    const verifyViewSrc = readRel('components/views/VerifyEmailView.tsx');

    expect(authServiceSrc).toContain('onboardingBookingUrl?: string');
    expect(verifyViewSrc).toContain('Schedule Onboarding Call');
    expect(verifyViewSrc).toContain('onboardingBookingUrl');
  });
});
