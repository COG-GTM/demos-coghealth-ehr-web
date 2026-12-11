import { API_BASE_URL } from './apiConfig';

const AUTH_TOKEN_KEY = 'coghealth_auth_token';

export class UnauthorizedError extends Error {
  constructor(message = 'Authentication required') {
    super(message);
    this.name = 'UnauthorizedError';
  }
}

type UnauthorizedListener = () => void;
const unauthorizedListeners = new Set<UnauthorizedListener>();

export const authSession = {
  getToken: (): string | null => sessionStorage.getItem(AUTH_TOKEN_KEY),
  setToken: (token: string) => sessionStorage.setItem(AUTH_TOKEN_KEY, token),
  clear: () => sessionStorage.removeItem(AUTH_TOKEN_KEY),
  onUnauthorized: (listener: UnauthorizedListener) => {
    unauthorizedListeners.add(listener);
    return () => {
      unauthorizedListeners.delete(listener);
    };
  },
};

function handleUnauthorized(rejectedToken: string | null, message?: string): never {
  if (authSession.getToken() === rejectedToken) {
    authSession.clear();
    unauthorizedListeners.forEach((listener) => listener());
  }
  throw new UnauthorizedError(message);
}

interface RequestOptions extends RequestInit {
  params?: Record<string, string | number | boolean | undefined>;
  authenticated?: boolean;
}

export async function request<T>(endpoint: string, options: RequestOptions = {}): Promise<T> {
  const { params, authenticated = true, ...fetchOptions } = options;
  
  let url = `${API_BASE_URL}${endpoint}`;
  
  if (params) {
    const searchParams = new URLSearchParams();
    Object.entries(params).forEach(([key, value]) => {
      if (value !== undefined) {
        searchParams.append(key, String(value));
      }
    });
    const queryString = searchParams.toString();
    if (queryString) {
      url += `?${queryString}`;
    }
  }

  const headers = new Headers(fetchOptions.headers);
  headers.set('Content-Type', 'application/json');

  const token = authenticated ? authSession.getToken() : null;
  if (authenticated) {
    if (!token) {
      handleUnauthorized(token);
    }
    headers.set('Authorization', `Bearer ${token}`);
  }

  const response = await fetch(url, {
    ...fetchOptions,
    headers,
  });

  if (authenticated && response.status === 401) {
    handleUnauthorized(token, `API Error: ${response.status} ${response.statusText}`);
  }

  if (!response.ok) {
    throw new Error(`API Error: ${response.status} ${response.statusText}`);
  }

  return response.json();
}

export const api = {
  get: <T>(endpoint: string, params?: Record<string, string | number | boolean | undefined>) => 
    request<T>(endpoint, { method: 'GET', params }),
  
  post: <T>(endpoint: string, data?: unknown) => 
    request<T>(endpoint, { method: 'POST', body: JSON.stringify(data) }),
  
  put: <T>(endpoint: string, data?: unknown) => 
    request<T>(endpoint, { method: 'PUT', body: JSON.stringify(data) }),
  
  delete: <T>(endpoint: string) => 
    request<T>(endpoint, { method: 'DELETE' }),
};
