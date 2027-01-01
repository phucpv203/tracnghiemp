/**
 * apiService - Dịch vụ gọi API đến backend
 *
 * Tự động gắn Authorization: Bearer <token> từ localStorage.
 * Tự động gắn X-Device-Id header từ deviceService.
 * Khi backend trả 401 (token sai/hết hạn/phiên bị thay thế) → thông báo auth.
 * Khi backend trả 403 với code=COURSE_LOCKED → ném lỗi kèm code để frontend xử lý.
 */
import { authService } from './authService';
import { deviceService } from './deviceService';

const API_BASE = import.meta.env.VITE_API_URL || 'http://localhost:4000';

// Callback khi nhận 401 — App.jsx sẽ đăng ký để xử lý logout
let onUnauthorized = null;
export function setOnUnauthorized(cb) {
  onUnauthorized = cb;
}

async function request(path, options = {}) {
  const token = authService.getToken();
  const headers = {
    'Content-Type': 'application/json',
    ...(options.headers || {}),
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  // Gắn Device_ID (Fingerprint.js) vào header của mọi request
  try {
    headers['X-Device-Id'] = await deviceService.getDeviceId();
  } catch (_) {
    // browser-only, ignore
  }

  const method = options.method || 'GET';
  console.log(`[api] ${method} ${path}`, { hasToken: !!token });

  // Tách signal ra khỏi options để tránh override headers/credentials
  const { signal, ...fetchOptions } = options;

  let response;
  try {
    response = await fetch(`${API_BASE}${path}`, {
      headers,
      credentials: 'include',
      ...fetchOptions,
      signal,
    });
  } catch (err) {
    // AbortError (khi dùng AbortController) - không phải lỗi thật
    if (err.name === 'AbortError') throw err;
    throw new Error(err.message || 'Lỗi kết nối đến server.');
  }

  console.log(`[api] ${method} ${path} → ${response.status}`);

  // 401 = token hết hạn / sai / phiên bị thay thế (login ở nơi khác)
  if (response.status === 401) {
    let body = null;
    try {
      body = await response.json();
    } catch (_) {
      // ignore
    }
    console.warn('[api] 401:', body?.message);
    if (onUnauthorized) {
      onUnauthorized(body?.message || 'Phiên đăng nhập hết hạn. Vui lòng đăng nhập lại.');
    }
    throw new Error(body?.message || 'Phiên đăng nhập hết hạn.');
  }

  if (!response.ok) {
    const errorData = await response.json().catch(() => null);
    console.error(`[api] ${method} ${path} error:`, errorData);

    // 403 COURSE_LOCKED - ném lỗi với code để frontend xử lý
    if (response.status === 403 && errorData?.code === 'COURSE_LOCKED') {
      const err = new Error(errorData?.message || 'Không có quyền truy cập môn học.');
      err.code = 'COURSE_LOCKED';
      throw err;
    }

    const error = new Error(errorData?.message || `API ${response.status}: ${response.statusText}`);
    if (errorData?.code) error.code = errorData.code;
    if (errorData?.email) error.email = errorData.email;
    if (errorData?.existingDevice) error.existingDevice = errorData.existingDevice;
    throw error;
  }

  return response.json();
}

export const apiService = {

  // ===== Auth =====
  login: (payload) => request('/auth/login', { method: 'POST', body: JSON.stringify(payload) }),
  register: (payload) => request('/auth/register', { method: 'POST', body: JSON.stringify(payload) }),
  verifyEmail: (payload) => request('/auth/verify-email', { method: 'POST', body: JSON.stringify(payload) }),
  resendOtp: (payload) => request('/auth/resend-otp', { method: 'POST', body: JSON.stringify(payload) }),
  forgotPassword: (payload) => request('/auth/forgot-password', { method: 'POST', body: JSON.stringify(payload) }),
  resetPassword: (payload) => request('/auth/reset-password', { method: 'POST', body: JSON.stringify(payload) }),
  requestDeviceOtp: (payload) => request('/auth/request-device-otp', { method: 'POST', body: JSON.stringify(payload) }),
  googleLogin: (payload) => request('/auth/google', { method: 'POST', body: JSON.stringify(payload) }),
  getCourseStudy: (courseId) => request(`/courses/${courseId}/study`),


  verifyDeviceOtp: (payload) => request('/auth/verify-device-otp', { method: 'POST', body: JSON.stringify(payload) }),
  me: () => request('/auth/me'),
  logout: () => request('/auth/logout', { method: 'POST' }),
  replaceDevice: (payload) => request('/auth/replace-device', { method: 'POST', body: JSON.stringify(payload) }),

  // ===== User account =====
  getAccountProfile: () => request('/account/profile'),
  updateAccountProfile: (payload) => request('/account/profile', { method: 'PATCH', body: JSON.stringify(payload) }),
  changeAccountPassword: (payload) => request('/account/password', { method: 'POST', body: JSON.stringify(payload) }),
  requestEmailChange: (payload) => request('/account/email-change/request', { method: 'POST', body: JSON.stringify(payload) }),
  verifyEmailChange: (payload) => request('/account/email-change/verify', { method: 'POST', body: JSON.stringify(payload) }),
  getAccountDevices: () => request('/account/devices'),
  revokeAccountDevice: (deviceId) => request(`/account/devices/${deviceId}`, { method: 'DELETE' }),
  getAccountHistory: () => request('/account/history'),

  // ===== Courses =====
  getCourses: () => request('/courses'),
  getCourseDetail: (courseId) => request(`/courses/${courseId}`),
  getCoursePreview: (courseId) => request(`/courses/${courseId}/preview`),

  // ===== Progress =====
  getProgress: () => request('/progress'),
  getProgressByUser: (userId) => request(`/progress/${userId}`),
  checkUnlock: (userId, courseId) => request(`/progress/${userId}/check-unlock/${courseId}`),
  unlockCourse: (userId, courseId) => request(`/progress/${userId}/unlock/${courseId}`, { method: 'POST' }),

  // ===== Top-up =====
  topUp: (points) => request('/progress/topup', { method: 'POST', body: JSON.stringify({ points }) }),

  // ===== PayOS =====
  createPayment: (points) => request('/payos/create-payment', { method: 'POST', body: JSON.stringify({ points }) }),
  checkPayment: (orderCode) => request(`/payos/check-payment/${orderCode}`),

  // ===== Exams =====
  getExam: (courseId, questionCount) =>
    request(`/exams/${courseId}${questionCount ? `?questions=${questionCount}` : ''}`),
  submitExam: (courseId, answers) =>
    request(`/exams/${courseId}/submit`, { method: 'POST', body: JSON.stringify({ answers }) }),

  // ===== Favorites =====
  getFavorites: () => request('/favorites'),
  toggleFavorite: (courseId) => request('/favorites/toggle', { method: 'POST', body: JSON.stringify({ courseId }) }),

  // ===== Site settings =====
  getSeasonalTheme: () => request('/settings/theme'),
  updateSeasonalTheme: (theme) =>
    request('/settings/theme', { method: 'PUT', body: JSON.stringify({ theme }) }),

  // ===== Admin =====
  getAdminStats: () => request('/admin/stats'),
  getUsers: (searchTerm, options = {}) => {
    const query = searchTerm ? `?search=${encodeURIComponent(searchTerm)}` : '';
    return request(`/admin/users${query}`, options);
  },
  updateUser: (id, data) => request(`/admin/users/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  getAdminCourses: (searchTerm) => {
    const query = searchTerm ? `?search=${encodeURIComponent(searchTerm)}` : '';
    return request(`/admin/courses${query}`);
  },
  createCourse: (data) => request('/admin/courses', { method: 'POST', body: JSON.stringify(data) }),
  updateCourse: (id, data) => request(`/admin/courses/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  deleteCourse: (id) => request(`/admin/courses/${id}`, { method: 'DELETE' }),
  createQuestion: (data) => request('/admin/questions', { method: 'POST', body: JSON.stringify(data) }),
  updateQuestion: (id, data) => request(`/admin/questions/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  importQuestions: (courseId, questions) =>
    request('/admin/questions/import', { method: 'POST', body: JSON.stringify({ courseId, questions }) }),
  deleteAllQuestions: (courseId) => request(`/admin/courses/${courseId}/questions`, { method: 'DELETE' }),
  deleteQuestion: (questionId) => request(`/admin/questions/${questionId}`, { method: 'DELETE' }),
  updateUserPassword: (id, password) =>
    request(`/admin/users/${id}`, { method: 'PUT', body: JSON.stringify({ password }) }),
  updateUserPoints: (id, points) =>
    request(`/admin/users/${id}`, { method: 'PUT', body: JSON.stringify({ points }) }),
  deleteUser: (id) => request(`/admin/users/${id}`, { method: 'DELETE' }),
  getUserDevices: (userId) => request(`/admin/users/${userId}/devices`),
  deleteUserDevice: (userId, deviceId) => request(`/admin/users/${userId}/devices/${deviceId}`, { method: 'DELETE' }),
  updateUserScore: (userId, courseId, data) =>
    request(`/admin/users/${userId}/progress/${courseId}`, { method: 'PUT', body: JSON.stringify(data) }),

  // ===== Notes =====
  getNote: (page = 'dashboard') => request(`/notes?page=${page}`),
  getAllNotes: () => request('/notes/all'),
  updateNote: (page, content) => request(`/notes?page=${page}`, { method: 'PUT', body: JSON.stringify({ content }) }),
};
