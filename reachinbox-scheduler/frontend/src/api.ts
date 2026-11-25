
import axios from 'axios';

const api = axios.create({
  baseURL: 'http://localhost:5000/api',
  withCredentials: true,
  headers: {
    'Content-Type': 'application/json',
  },
});

export const getEmails = async () => {
  const response = await api.get('/emails');
  return response.data;
};

export const scheduleEmail = async (data: {
  senderEmail: string;
  recipients: string[];
  subject: string;
  body: string;
  scheduledAt: string;
  delaySeconds: number;
  hourlyLimit: number;
}) => {
  const response = await api.post('/emails/schedule', data);
  return response.data;
};

export const googleLogin = () => {
  window.location.href = 'http://localhost:5000/api/auth/google';
};

export const getCurrentUser = async () => {
  const response = await api.get('/auth/me');
  return response.data;
};

export const logout = async () => {
  const response = await api.post('/auth/logout');
  return response.data;
};

export default api;
