import { api, authSession, request, UnauthorizedError } from '../src/services/api';
import { authService } from '../src/services/authService';

class MemoryStorage {
  private store = new Map<string, string>();
  getItem(key: string) { return this.store.has(key) ? this.store.get(key)! : null; }
  setItem(key: string, value: string) { this.store.set(key, value); }
  removeItem(key: string) { this.store.delete(key); }
  clear() { this.store.clear(); }
}

function mockFetch(status: number, body: unknown = {}) {
  const fetchMock = jest.fn().mockResolvedValue({
    ok: status >= 200 && status < 300,
    status,
    statusText: String(status),
    json: async () => body,
  });
  global.fetch = fetchMock as unknown as typeof fetch;
  return fetchMock;
}

function sentHeaders(fetchMock: jest.Mock): Headers {
  return new Headers(fetchMock.mock.calls[0][1].headers);
}

describe('API client authentication', () => {
  beforeEach(() => {
    (globalThis as unknown as { sessionStorage: MemoryStorage }).sessionStorage = new MemoryStorage();
  });

  it('attaches the session token as a bearer Authorization header on every verb', async () => {
    authSession.setToken('test-token');
    const fetchMock = mockFetch(200, { ok: true });

    await api.get('/v1/patients/1');
    await api.post('/v1/patients', { a: 1 });
    await api.put('/v1/patients/1', { a: 1 });
    await api.delete('/v1/patients/1');

    expect(fetchMock).toHaveBeenCalledTimes(4);
    for (const [, init] of fetchMock.mock.calls) {
      expect(new Headers(init.headers).get('Authorization')).toBe('Bearer test-token');
    }
  });

  it('does not let caller headers replace the Authorization header', async () => {
    authSession.setToken('test-token');
    const fetchMock = mockFetch(200);

    await request('/v1/patients/1', { headers: { Authorization: 'Bearer forged', 'Content-Type': 'text/plain' } });

    expect(sentHeaders(fetchMock).get('Content-Type')).toBe('application/json');
    expect(sentHeaders(fetchMock).get('Authorization')).toBe('Bearer test-token');
  });

  it('refuses to call PHI endpoints without a session token', async () => {
    const fetchMock = mockFetch(200, [{ id: 1 }]);
    const listener = jest.fn();
    const unsubscribe = authSession.onUnauthorized(listener);

    await expect(api.get('/v1/patients/1')).rejects.toBeInstanceOf(UnauthorizedError);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(listener).toHaveBeenCalledTimes(1);
    unsubscribe();
  });

  it('clears the session and notifies listeners on a 401 response', async () => {
    authSession.setToken('expired-token');
    mockFetch(401);
    const listener = jest.fn();
    const unsubscribe = authSession.onUnauthorized(listener);

    await expect(api.get('/v1/encounters/1')).rejects.toBeInstanceOf(UnauthorizedError);
    expect(authSession.getToken()).toBeNull();
    expect(listener).toHaveBeenCalledTimes(1);
    unsubscribe();
  });

  it('keeps a newer session when a request sent with an older token returns 401', async () => {
    authSession.setToken('old-token');
    let resolveFetch: (value: unknown) => void = () => {};
    global.fetch = jest.fn(() => new Promise((resolve) => { resolveFetch = resolve; })) as unknown as typeof fetch;
    const listener = jest.fn();
    const unsubscribe = authSession.onUnauthorized(listener);

    const pending = api.get('/v1/patients/1');
    authSession.setToken('new-token');
    resolveFetch({ ok: false, status: 401, statusText: '401', json: async () => ({}) });

    await expect(pending).rejects.toBeInstanceOf(UnauthorizedError);
    expect(authSession.getToken()).toBe('new-token');
    expect(listener).not.toHaveBeenCalled();
    unsubscribe();
  });

  it('logs in without a token and stores the returned token', async () => {
    const fetchMock = mockFetch(200, { token: 'new-token', type: 'Bearer' });

    sessionStorage.setItem('coghealth_session_id', 'previous-audit-session');
    await authService.login('clinician', 'pw');

    expect(fetchMock.mock.calls[0][0]).toBe('http://api.test/api/api/auth/login');
    expect(sentHeaders(fetchMock).get('Authorization')).toBeNull();
    expect(authSession.getToken()).toBe('new-token');
    expect(sessionStorage.getItem('coghealth_session_id')).toBeNull();
  });
});
