import axios from 'axios';

const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:8000';

const apiClient = axios.create({
  baseURL: `${API_URL}/api`,
  headers: {
    'Content-Type': 'application/json',
  },
});

// Add auth token to requests
apiClient.interceptors.request.use((config) => {
  const token = localStorage.getItem('echosight_auth_token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

export const api = {
  // Analytics
  async getAnalyticsSummary(sessionId?: string) {
    const params = sessionId ? { session_id: sessionId } : {};
    const response = await apiClient.get('/analytics/summary', { params });
    return response.data;
  },

  async getTimeline(days = 7, sessionId?: string) {
    const params: any = { days };
    if (sessionId) params.session_id = sessionId;
    const response = await apiClient.get('/analytics/timeline', { params });
    return response.data;
  },

  async getCommandBreakdown(sessionId?: string) {
    const params = sessionId ? { session_id: sessionId } : {};
    const response = await apiClient.get('/analytics/commands', { params });
    return response.data;
  },

  async getSiteStats(sessionId?: string) {
    const params = sessionId ? { session_id: sessionId } : {};
    const response = await apiClient.get('/analytics/sites', { params });
    return response.data;
  },

  // Events
  async getRecentEvents(limit = 50, sessionId?: string) {
    const params: any = { limit };
    if (sessionId) params.session_id = sessionId;
    const response = await apiClient.get('/events/recent', { params });
    return response.data;
  },

  // Auth
  async login(email: string, password: string) {
    const formData = new FormData();
    formData.append('username', email);
    formData.append('password', password);
    const response = await apiClient.post('/auth/login', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
    return response.data;
  },

  async register(email: string, password: string, name?: string) {
    const response = await apiClient.post('/auth/register', { email, password, name });
    return response.data;
  },

  async getProfile() {
    const response = await apiClient.get('/users/profile');
    return response.data;
  },

  async updatePreferences(preferences: any) {
    const response = await apiClient.put('/users/preferences', preferences);
    return response.data;
  },
};
