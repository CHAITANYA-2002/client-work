import axios, { AxiosInstance } from 'axios';

const envUrl = (import.meta as any).env?.VITE_API_URL;
const API_URL = envUrl !== undefined ? envUrl : 'http://localhost:3001';

// Create axios instance with default config.
// Authentication is JWT-only — see request interceptor below for bearer token injection.
const api: AxiosInstance = axios.create({
  baseURL: `${API_URL}/api`,
  timeout: 30000,
  headers: {
    'Content-Type': 'application/json',
  },
});

// Request interceptor: attach JWT Bearer token if available
api.interceptors.request.use((config) => {
  const token = localStorage.getItem('auth_token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// Response interceptor: redirect to login on 401
api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      const token = localStorage.getItem('auth_token');
      // Only redirect if we had a token (i.e., session expired)
      // Don't redirect if we're on the login page
      if (token && !window.location.pathname.includes('/login')) {
        localStorage.removeItem('auth_token');
        localStorage.removeItem('auth_user');
        window.location.href = '/login';
      }
    }
    return Promise.reject(error);
  }
);

export default api;
