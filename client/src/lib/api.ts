import axios from 'axios';

let inMemoryAccessToken: string | null = null;

export function setAccessToken(token: string | null) {
  inMemoryAccessToken = token;
}

export function getAccessToken(): string | null {
  return inMemoryAccessToken;
}

export const api = axios.create({
  baseURL:
    import.meta.env.VITE_API_URL ||
    (import.meta.env.PROD ? '/api/v1' : 'http://localhost:4000/api/v1'),
  withCredentials: true,
});

api.interceptors.request.use((config) => {
  if (inMemoryAccessToken) {
    config.headers.Authorization = `Bearer ${inMemoryAccessToken}`;
  }
  return config;
});

let refreshing: Promise<string> | null = null;

export async function refreshSessionToken(): Promise<string> {
  if (!refreshing) {
    refreshing = api
      .post('/auth/refresh')
      .then((res) => {
        const nextToken = res.data.accessToken;
        setAccessToken(nextToken);
        return nextToken;
      })
      .finally(() => {
        refreshing = null;
      });
  }
  return refreshing;
}

api.interceptors.response.use(
  (r) => r,
  async (error) => {
    const original = error.config;
    const url = String(original?.url || '');
    const isAuthEndpoint =
      url.includes('/auth/login') || url.includes('/auth/mfa') || url.includes('/auth/refresh');

    if (error.response?.status === 401 && !isAuthEndpoint && !original?._retry) {
      original._retry = true;
      try {
        const token = await refreshSessionToken();
        original.headers.Authorization = `Bearer ${token}`;
        return api(original);
      } catch {
        setAccessToken(null);
        if (!location.pathname.startsWith('/login')) {
          location.href = '/login';
        }
      }
    }
    return Promise.reject(error);
  }
);

export const slug = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

export function errorMessage(e: any) {
  return (
    e?.response?.data?.error ||
    e?.response?.data?.errors?.map((x: any) => `${x.field}: ${x.message}`).join('\n') ||
    e?.message ||
    'Request failed'
  );
}
