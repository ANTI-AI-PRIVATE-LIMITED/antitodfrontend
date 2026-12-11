import api from '../client';
import { API_ENDPOINTS, AUTH_CONFIG } from '../../config/config';
import { clearAllUserBrowserData } from '../../src/utils/userStorage';

export interface LoginCredentials {
    AdminEmail: string;
    AdminPassword: string;
}

export interface AuthGroup {
    GroupId: string;
    Name?: string;
    Description?: string;
    GroupName?: string;
    GroupID?: string;
}

/** Password step succeeded — OTP email sent; no session token yet. */
export interface MfaChallengeResponse {
    message: string;
    mfaRequired: true;
    AdminID: string;
    AdminEmail: string;
    otpExpiresInSeconds?: number;
}

export interface AdminAccountSummary {
    CustomerID: string;
    Name: string;
    Plan?: string;
    PlanStatus?: string;
}

export interface AdminUserProfile {
    AdminID: string;
    AdminEmail: string;
    DisplayName?: string | null;
    CustomerID?: string | null;
}

export interface LoginResponse {
    message: string;
    token: string;
    expiresAt?: string;
    expiresInSeconds?: number;
    admin?: AdminUserProfile;
    account?: AdminAccountSummary | null;
    groups?: AuthGroup[];
    permissions?: string[];
    mfaRequired?: false;
}

export type AdminLoginResult = MfaChallengeResponse | LoginResponse;

export interface VerifyOtpCredentials {
    AdminID: string;
    AdminEmail?: string;
    OtpCode: string;
}

export interface MeResponse {
    admin: AdminUserProfile;
    account?: AdminAccountSummary | null;
    groups: AuthGroup[];
    permissions: string[];
}

export interface UpdateProfileResponse {
    message: string;
    admin: AdminUserProfile;
    account?: AdminAccountSummary | null;
}

export interface VerifyTokenResponse {
    message: string;
    admin?: { AdminID: string; AdminEmail: string; CustomerID?: string | null };
    permissions?: string[];
}

export const authService = {
    /**
     * Step 1: Admin login with email + password. Returns MFA challenge when email OTP is required.
     */
    async login(credentials: LoginCredentials): Promise<AdminLoginResult> {
        const response = await api.post<AdminLoginResult>(
            API_ENDPOINTS.ADMIN_LOGIN,
            credentials
        );
        return response.data;
    },

    /**
     * Step 2: Verify 6-digit email OTP. Returns JWT session token, expiration, and user permissions.
     */
    async verifyOtp(credentials: VerifyOtpCredentials): Promise<LoginResponse> {
        const response = await api.post<LoginResponse>(
            API_ENDPOINTS.ADMIN_VERIFY_OTP,
            credentials
        );
        return response.data;
    },

    /**
     * Restore admin identity, tenant customerId, and permissions for the active session.
     */
    async me(): Promise<MeResponse> {
        const response = await api.get<MeResponse>(API_ENDPOINTS.ADMIN_ME);
        return response.data;
    },

    /** BUG-045 (F20): update the signed-in user's profile / organization account details. */
    async updateProfile(payload: {
        DisplayName?: string | null;
        AccountName?: string;
    }): Promise<UpdateProfileResponse> {
        const response = await api.patch<UpdateProfileResponse>(API_ENDPOINTS.ADMIN_ME, payload);
        return response.data;
    },

    /**
     * Verify admin auth token validity.
     */
    async verifyToken(): Promise<VerifyTokenResponse> {
        const response = await api.post<VerifyTokenResponse>(
            API_ENDPOINTS.VERIFY_ADMIN_TOKEN
        );
        return response.data;
    },

    /**
     * Request password reset email (rate-limited, sends link to unlock or reset).
     */
    /** BUG-045: change the signed-in user's password (needs the current one). */
    async changePassword(currentPassword: string, newPassword: string): Promise<{ message: string }> {
        const response = await api.post<{ message: string }>(API_ENDPOINTS.ADMIN_CHANGE_PASSWORD, {
            CurrentPassword: currentPassword,
            NewPassword: newPassword,
        });
        return response.data;
    },

    async forgotPassword(adminEmail: string): Promise<{ message: string }> {
        const response = await api.post<{ message: string }>(
            API_ENDPOINTS.ADMIN_FORGOT_PASSWORD,
            { AdminEmail: adminEmail }
        );
        return response.data;
    },

    /**
     * Reset password using token from reset email.
     */
    async resetPassword(token: string, newPassword: string): Promise<{ message: string }> {
        const response = await api.post<{ message: string }>(
            API_ENDPOINTS.ADMIN_RESET_PASSWORD,
            { token, newPassword }
        );
        return response.data;
    },

    /**
     * Verify email with token from confirmation email.
     */
    async verifyEmail(token: string): Promise<{ message: string; AdminEmail?: string; alreadyVerified?: boolean; onboardingBookingUrl?: string }> {
        const response = await api.post<{ message: string; AdminEmail?: string; alreadyVerified?: boolean; onboardingBookingUrl?: string }>(
            API_ENDPOINTS.ADMIN_VERIFY_EMAIL,
            { token }
        );
        return response.data;
    },

    /**
     * Resend verification email for unverified account (Task 100).
     */
    async resendVerification(adminEmail: string): Promise<{ message: string }> {
        const response = await api.post<{ message: string }>(
            API_ENDPOINTS.ADMIN_RESEND_VERIFICATION,
            { AdminEmail: adminEmail }
        );
        return response.data;
    },

    /**
     * Public self-serve signup (Task 100).
     */
    async signup(payload: {
        AccountName: string;
        AdminEmail: string;
        AdminPassword: string;
        PlanChoice?: 'free' | 'basic';
    }): Promise<{
        message: string;
        account?: { AccountId: string; Name: string; Plan: string };
        admin?: { AdminID: string; AdminEmail: string } | null;
    }> {
        const response = await api.post(
            API_ENDPOINTS.ADMIN_SIGNUP,
            payload
        );
        return response.data;
    },

    /**
     * Logout. VAPT-005: this used to only clear local storage, so a captured token stayed valid
     * server-side for its full TTL after the user clicked "Logout". Best-effort notify the backend
     * to revoke the token too, but never let that block clearing local state - a slow or failed
     * request should not leave the UI looking signed in.
     */
    logout(): void {
        const token =
            localStorage.getItem(AUTH_CONFIG.TOKEN_KEY) || sessionStorage.getItem(AUTH_CONFIG.TOKEN_KEY);
        if (token) {
            api
                .post(API_ENDPOINTS.ADMIN_LOGOUT, {}, { headers: { [AUTH_CONFIG.TOKEN_HEADER]: token } })
                .catch(() => {
                    /* best effort - local state is cleared below regardless */
                });
        }
        clearAllUserBrowserData();
        localStorage.removeItem(AUTH_CONFIG.TOKEN_KEY);
        localStorage.removeItem(AUTH_CONFIG.TOKEN_EXPIRES_KEY);
        sessionStorage.removeItem(AUTH_CONFIG.TOKEN_KEY);
        sessionStorage.removeItem(AUTH_CONFIG.TOKEN_EXPIRES_KEY);
    },
};
