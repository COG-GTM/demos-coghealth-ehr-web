import { authSession, request } from './api';
import { AUDIT_SESSION_KEY } from './auditService';

interface LoginResponse {
  token: string;
  type: string;
}

export const authService = {
  login: async (username: string, password: string): Promise<void> => {
    const { token } = await request<LoginResponse>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ username, password }),
      authenticated: false,
    });
    if (!token) {
      throw new Error('Login response did not include a token');
    }
    sessionStorage.removeItem(AUDIT_SESSION_KEY);
    authSession.setToken(token);
  },

  logout: () => authSession.clear(),

  isAuthenticated: () => authSession.getToken() !== null,
};
