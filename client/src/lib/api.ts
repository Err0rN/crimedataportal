import axios from 'axios';

export const api = axios.create({
  baseURL:
    import.meta.env.VITE_API_URL ||
    (import.meta.env.PROD ? '/api/v1' : 'http://localhost:4000/api/v1'),
  withCredentials: true,
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('casebook-token');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

let refreshing: Promise<string> | null = null;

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
        if (!refreshing) {
          refreshing = api
            .post('/auth/refresh')
            .then((res) => {
              const nextToken = res.data.accessToken;
              localStorage.setItem('casebook-token', nextToken);
              return nextToken;
            })
            .finally(() => {
              refreshing = null;
            });
        }
        const token = await refreshing;
        original.headers.Authorization = `Bearer ${token}`;
        return api(original);
      } catch {
        localStorage.removeItem('casebook-token');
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
