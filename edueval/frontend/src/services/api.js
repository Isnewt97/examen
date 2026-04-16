// src/services/api.js
import axios from 'axios';

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || '/api',
  timeout: 30000,
  headers: { 'Content-Type': 'application/json' },
});

// Injecter le token au démarrage depuis le store persisté
const stored = JSON.parse(localStorage.getItem('edueval-auth') || '{}');
if (stored?.state?.accessToken) {
  api.defaults.headers.common['Authorization'] = `Bearer ${stored.state.accessToken}`;
}

// ── Intercepteur de réponse : refresh token auto ──────────────
let isRefreshing = false;
let failedQueue = [];

const processQueue = (error, token = null) => {
  failedQueue.forEach(prom => error ? prom.reject(error) : prom.resolve(token));
  failedQueue = [];
};

api.interceptors.response.use(
  res => res,
  async (error) => {
    const original = error.config;

    if (error.response?.status === 401 && !original._retry) {
      if (isRefreshing) {
        return new Promise((resolve, reject) => {
          failedQueue.push({ resolve, reject });
        }).then(token => {
          original.headers['Authorization'] = `Bearer ${token}`;
          return api(original);
        });
      }

      original._retry = true;
      isRefreshing = true;

      try {
        const state = JSON.parse(localStorage.getItem('edueval-auth') || '{}');
        const refreshToken = state?.state?.refreshToken;

        if (!refreshToken) throw new Error('No refresh token');

        const { data } = await axios.post('/api/auth/refresh', { refreshToken });
        const { accessToken, refreshToken: newRefresh } = data;

        api.defaults.headers.common['Authorization'] = `Bearer ${accessToken}`;
        original.headers['Authorization'] = `Bearer ${accessToken}`;

        // Mettre à jour le store
        const { useAuthStore } = await import('../store/authStore');
        useAuthStore.getState().setTokens(accessToken, newRefresh);

        processQueue(null, accessToken);
        return api(original);
      } catch (err) {
        processQueue(err, null);
        const { useAuthStore } = await import('../store/authStore');
        useAuthStore.getState().logout();
        window.location.href = '/login';
        return Promise.reject(err);
      } finally {
        isRefreshing = false;
      }
    }

    return Promise.reject(error);
  }
);

export default api;
