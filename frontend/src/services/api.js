import axios from 'axios';

const api = axios.create({
  baseURL: '/api',
  headers: {
    'Content-Type': 'application/json',
  },
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('auth_token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

export const getPendingReviews = async () => {
  const response = await api.get('/reviews/pending');
  return response.data;
};

export const getAllClients = async () => {
  const response = await api.get('/onboarding/clients');
  return response.data;
};

export const updateClientPlan = async (clientId, planType) => {
  const response = await api.post(`/onboarding/clients/${clientId}/plan`, { plan_type: planType });
  return response.data;
};

export const getClientProfiles = async (clientId, { signal, timeout = 12000 } = {}) => {
  const response = await api.get(`/onboarding/clients/${clientId}/profiles`, {
    signal,
    timeout,
  });
  return response.data;
};

export const saveClientProfile = async (clientId, profile) => {
  const response = await api.post(`/onboarding/clients/${clientId}/profiles`, profile);
  return response.data;
};

export const deleteClientProfile = async (clientId, profileId) => {
  const response = await api.delete(`/onboarding/clients/${clientId}/profiles/${profileId}`);
  return response.data;
};

export const updateClientGirlLine = async (clientId, profileId, lineNumber) => {
  const response = await api.post(`/onboarding/clients/${clientId}/profiles/${profileId}/line`, {
    line_number: lineNumber,
  });
  return response.data;
};

export const updateClientStatus = async (clientId, status) => {
  const response = await api.post(`/onboarding/clients/${clientId}/status`, { status });
  return response.data;
};

export const updateClientPhone = async (clientId, phoneNumber) => {
  const response = await api.post(`/onboarding/clients/${clientId}/phone`, { phone_number: phoneNumber });
  return response.data;
};

export const updateClientPasscode = async (clientId, passcode) => {
  const response = await api.post(`/onboarding/clients/${clientId}/passcode`, { passcode });
  return response.data;
};

export const approveReview = async (reviewId, customReply = null) => {
  const response = await api.post(`/reviews/${reviewId}/approve`, { custom_reply: customReply });
  return response.data;
};

export const rejectReview = async (reviewId) => {
  const response = await api.post(`/reviews/${reviewId}/reject`);
  return response.data;
};

export const getVivastreetStatus = async () => {
  const response = await api.get('/settings/vivastreet');
  return response.data;
};

export const connectVivastreet = async () => {
  const response = await api.post('/settings/vivastreet/connect');
  return response.data;
};

export const getSessions = async (clientId = null) => {
  const response = await api.get('/sessions', {
    params: clientId ? { client_id: clientId } : {},
  });
  return response.data;
};

export const getSessionMessages = async (sessionId, { limit = 80, markRead = true } = {}) => {
  const response = await api.get(`/sessions/${sessionId}/messages`, {
    params: {
      limit,
      mark_read: markRead,
    },
  });
  return response.data;
};

export const getStreetActions = async (sessionId) => {
  const response = await api.get(`/sessions/${sessionId}/street-actions`);
  return response.data;
};

export const sendManualReply = async (sessionId, content) => {
  const response = await api.post(`/sessions/${sessionId}/reply`, {
    sender: 'manager',
    content: content,
  });
  return response.data;
};

export const getBookings = async () => {
  const response = await api.get('/bookings');
  return response.data;
};

export const updateBookingStatus = async (bookingId, status) => {
  const response = await api.post(`/bookings/${bookingId}/status?status=${status}`);
  return response.data;
};

export const deleteBooking = async (bookingId) => {
  const response = await api.delete(`/bookings/${bookingId}`);
  return response.data;
};

export const getSettings = async () => {
  const response = await api.get('/settings');
  return response.data;
};

export const updateSettings = async (settingsData) => {
  const response = await api.put('/settings', settingsData);
  return response.data;
};

export const getReplyWizard = async () => {
  const response = await api.get('/settings/reply-wizard');
  return response.data;
};

export const saveReplyWizard = async (wizardData) => {
  const response = await api.post('/settings/reply-wizard', wizardData);
  return response.data;
};

export const getAgencyProfiles = async ({ signal, timeout = 12000 } = {}) => {
  const response = await api.get('/settings/agency-profiles', {
    signal,
    timeout,
  });
  return response.data;
};

export const saveAgencyProfile = async (profile) => {
  const response = await api.post('/settings/agency-profiles', profile);
  return response.data;
};

export const deleteAgencyProfile = async (profileId) => {
  const response = await api.delete(`/settings/agency-profiles/${profileId}`);
  return response.data;
};

export const parseVoiceWizard = async (transcript, language = 'en', modelName = '') => {
  const response = await api.post('/settings/voice-wizard', {
    transcript,
    language,
    model_name: modelName,
  });
  return response.data;
};

export const getReplyPatterns = async () => {
  const response = await api.get('/reply-library');
  return response.data;
};

export const createReplyPattern = async (payload) => {
  const response = await api.post('/reply-library', payload);
  return response.data;
};

export const deleteReplyPattern = async (patternId) => {
  const response = await api.delete(`/reply-library/${patternId}`);
  return response.data;
};

export const sendSimulatorMessage = async (payload) => {
  const response = await api.post('/webhooks/simulator', payload);
  return response.data;
};

// ─── Onboarding & Phone Number APIs ───

export const getOnboardingStatus = async () => {
  const response = await api.get('/onboarding/status');
  return response.data;
};

export const registerBusiness = async (data) => {
  const response = await api.post('/onboarding/register', data);
  return response.data;
};

export const getWeeklyCharge = async () => {
  const response = await api.get('/onboarding/weekly-charge');
  return response.data;
};

export const loginAccount = async (email, passcode) => {
  const response = await api.post('/onboarding/login', { email, passcode });
  return response.data;
};

export const verifyStripeSession = async (sessionId) => {
  const response = await api.get(`/payments/verify-session?session_id=${encodeURIComponent(sessionId)}`);
  return response.data;
};

export const completeOnboarding = async (data) => {
  const response = await api.post('/onboarding/complete', data);
  return response.data;
};

export const processCheckout = async (paymentData) => {
  const response = await api.post('/payments/checkout', paymentData);
  return response.data;
};

export const createStripeCheckoutSession = async (paymentData) => {
  const response = await api.post('/payments/create-checkout-session', paymentData);
  return response.data;
};

export const getReceivedPayments = async () => {
  const response = await api.get('/payments/received');
  return response.data;
};

export const refundPayment = async (paymentId) => {
  const response = await api.post(`/payments/${paymentId}/refund`);
  return response.data;
};

export const getTrialLink = async () => {
  const response = await api.get('/onboarding/trial-link');
  return response.data;
};

export const rotateTrialLink = async () => {
  const response = await api.post('/onboarding/trial-link');
  return response.data;
};

export const claimTrial = async (data) => {
  const response = await api.post('/onboarding/claim-trial', data);
  return response.data;
};

export const getAffiliates = async () => {
  const response = await api.get('/onboarding/affiliates');
  return response.data;
};

export const createAffiliate = async (name) => {
  const response = await api.post('/onboarding/affiliates', { name });
  return response.data;
};

export const deleteAffiliate = async (affiliateId) => {
  const response = await api.delete(`/onboarding/affiliates/${affiliateId}`);
  return response.data;
};

export const recordAffiliateClick = async (code) => {
  const response = await api.post('/onboarding/affiliate-click', { code });
  return response.data;
};

export const searchPhoneNumbers = async (country = 'GB', areaCode = null, contains = null) => {
  const params = new URLSearchParams({ country });
  if (areaCode) params.append('area_code', areaCode);
  if (contains) params.append('contains', contains);
  const response = await api.get(`/phone-numbers/search?${params.toString()}`);
  return response.data;
};

export const updateWeeklyCharge = async (chargePayload) => {
  const body = typeof chargePayload === 'object' && chargePayload !== null
    ? chargePayload
    : { weekly_charge: chargePayload };
  const response = await api.post('/onboarding/weekly-charge', body);
  return response.data;
};

export const purchasePhoneNumber = async (phoneNumber, countryCode = 'GB', bundleSid = null, addressSid = null) => {
  const response = await api.post('/phone-numbers/purchase', {
    phone_number: phoneNumber,
    country_code: countryCode,
    bundle_sid: bundleSid,
    address_sid: addressSid,
  });
  return response.data;
};

export const uploadVideo = async (file, onProgress = null) => {
  const formData = new FormData();
  formData.append('file', file);

  const response = await api.post('/uploads/video', formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
    onUploadProgress: (progressEvent) => {
      if (onProgress && progressEvent.total) {
        const percent = Math.round((progressEvent.loaded * 100) / progressEvent.total);
        onProgress(percent);
      }
    },
  });
  return response.data;
};

export const uploadPhoto = async (file, onProgress = null) => {
  const formData = new FormData();
  formData.append('file', file);

  const response = await api.post('/uploads/photo', formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
    onUploadProgress: (progressEvent) => {
      if (onProgress && progressEvent.total) {
        const percent = Math.round((progressEvent.loaded * 100) / progressEvent.total);
        onProgress(percent);
      }
    },
  });
  return response.data;
};

export default api;
