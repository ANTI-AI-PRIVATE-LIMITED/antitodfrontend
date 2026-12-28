import api from '../client';
import { API_ENDPOINTS } from '../../config/config';

export interface AdminSession {
    sessionId: string;
    device: string;
    ipAddress: string | null;
    isCurrent: boolean;
    signedInAt: string;
    lastActiveAt: string | null;
    expiresAt: string | null;
}

class SessionsService {
    async listSessions(): Promise<{ sessions: AdminSession[]; total: number }> {
        const res = await api.get<{ sessions: AdminSession[]; total: number }>(API_ENDPOINTS.SESSIONS_LIST);
        return res.data;
    }

    async revokeSession(sessionId: string): Promise<void> {
        await api.delete(API_ENDPOINTS.SESSION_REVOKE.replace(':sessionId', encodeURIComponent(sessionId)));
    }

    async revokeOtherSessions(): Promise<{ revoked: number }> {
        const res = await api.post<{ revoked: number }>(API_ENDPOINTS.SESSIONS_REVOKE_OTHERS);
        return res.data;
    }
}

export const sessionsService = new SessionsService();
export default sessionsService;
