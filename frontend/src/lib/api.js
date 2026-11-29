import { axiosInstance } from "./axios";

export const signup = async (signupData) => {
  const response = await axiosInstance.post("/auth/signup", signupData);
  return response.data;
};

export const verifySignupCode = async (payload) => {
  const response = await axiosInstance.post("/auth/verify-code", payload);
  return response.data;
};

export const login = async (loginData) => {
  const response = await axiosInstance.post("/auth/login", loginData);
  return response.data;
};
// { enabled, clientId }: whether "Continue with Google" is configured on the server.
export const getGoogleAuthConfig = async () => {
  try {
    const response = await axiosInstance.get("/auth/google/config");
    return response.data;
  } catch {
    return { enabled: false };
  }
};

// Exchanges the code from Google's popup for a LofiTalk session (cookie).
export const googleLogin = async (code) => {
  const response = await axiosInstance.post(
    "/auth/google",
    { code },
    { headers: { "X-Requested-With": "XmlHttpRequest" } }
  );
  return response.data;
};

export const logout = async () => {
  const response = await axiosInstance.post("/auth/logout");
  return response.data;
};

export const requestPasswordReset = async (payload) => {
  const response = await axiosInstance.post("/auth/forgot-password", payload);
  return response.data;
};

export const resetPasswordWithCode = async (payload) => {
  const response = await axiosInstance.post("/auth/reset-password", payload);
  return response.data;
};

export const getAuthUser = async () => {
  try {
    const res = await axiosInstance.get("/auth/me");
    return res.data;
  } catch (error) {
    console.log("Error in getAuthUser:", error);
    return null;
  }
};

// Uploads a profile picture (multipart field "avatar"); returns { profilePic, avatarVersion, avatar }.
export const uploadAvatar = async ({ blob, fileName }) => {
  const formData = new FormData();
  formData.append("avatar", blob, fileName);
  const response = await axiosInstance.post("/avatars", formData);
  return response.data;
};

export const completeOnboarding = async (userData) => {
  const response = await axiosInstance.post("/auth/onboarding", userData);
  return response.data;
};

export async function getUserFriends(options = {}) {
  const opts =
    typeof options === "number"
      ? { limit: options }
      : options && typeof options === "object"
      ? options
      : {};
  const fetchAll = opts.fetchAll !== false;
  const safeLimit = Math.min(Math.max(parseInt(opts.limit, 10) || 100, 1), 100);
  const maxPages = Math.max(1, parseInt(opts.maxPages, 10) || 20);

  const buildParams = (cursor) => {
    const params = { limit: safeLimit };
    if (cursor) params.cursor = cursor;
    if (opts.updatedAfter) params.updatedAfter = opts.updatedAfter;
    if (opts.fields) params.fields = opts.fields;
    if (opts.params && typeof opts.params === "object") {
      Object.assign(params, opts.params);
    }
    return params;
  };

  const fetchPage = async (cursor) => {
    const response = await axiosInstance.get("/users/friends", {
      params: buildParams(cursor),
    });
    return response.data;
  };

  if (!fetchAll) {
    const page = await fetchPage(opts.cursor);
    return page?.friends ?? page ?? [];
  }

  // Fetch until the API reports no more pages so large friend lists don't get truncated.
  const aggregated = [];
  let cursor = opts.cursor || null;
  let hasMore = true;
  let pagesFetched = 0;

  while (hasMore && pagesFetched < maxPages) {
    const page = await fetchPage(cursor);
    const pageFriends = page?.friends ?? page ?? [];
    aggregated.push(...pageFriends);

    const nextCursor = page?.nextCursor || null;
    hasMore = Boolean(page?.hasMore && nextCursor && nextCursor !== cursor);
    cursor = nextCursor;
    pagesFetched += 1;
  }

  return aggregated;
}

export async function getBlockedUsers() {
  const response = await axiosInstance.get("/users/blocked");
  return response.data;
}

export async function getRecommendedUsers(filters = {}) {
  const response = await axiosInstance.get("/users", { params: filters });
  return response.data;
}

export async function getFriendFilterStatus() {
  const response = await axiosInstance.get("/users/friend-filter-status");
  return response.data;
}

export async function getOutgoingFriendReqs() {
  const response = await axiosInstance.get("/users/outgoing-friend-requests");
  return response.data;
}

export async function sendFriendRequest(userId) {
  const response = await axiosInstance.post(`/users/friend-request/${userId}`);
  return response.data;
}

export async function cancelFriendRequest(userId) {
  const response = await axiosInstance.delete(
    `/users/friend-request/${userId}/cancel`
  );
  return response.data;
}

export async function getFriendRequests() {
  const response = await axiosInstance.get("/users/friend-requests");
  return response.data;
}

export async function getFortuneCookie() {
  const response = await axiosInstance.get("/users/fortune-cookie");
  return response.data;
}

export async function openFortuneCookie(payload) {
  const response = await axiosInstance.post("/users/fortune-cookie", payload);
  return response.data;
}

// Admins only (testing): makes today's cookie openable again.
export async function resetFortuneCookie() {
  const response = await axiosInstance.delete("/users/fortune-cookie");
  return response.data;
}

export async function acceptFriendRequest(requestId) {
  const response = await axiosInstance.put(
    `/users/friend-request/${requestId}/accept`
  );
  return response.data;
}

export async function getChatThreads() {
  const response = await axiosInstance.get("/chat/threads");
  return response.data;
}

export async function getChatThreadWithUser(userId, options = {}) {
  const { limit = 20, before, after } =
    typeof options === "number" ? { limit: options } : options;

  const response = await axiosInstance.get(`/chat/threads/user/${userId}`, {
    params: { limit, before, after },
  });
  return response.data;
}

export async function getChatMessages(threadId, options = {}) {
  const { limit = 20, before, after } =
    typeof options === "number" ? { limit: options } : options;

  const response = await axiosInstance.get(`/chat/threads/${threadId}/messages`, {
    params: { limit, before, after },
  });
  return response.data;
}

export async function sendChatMessage(payload) {
  const response = await axiosInstance.post("/chat/messages", payload);
  return response.data;
}

export async function markChatThreadRead(threadId) {
  const response = await axiosInstance.post(`/chat/threads/${threadId}/read`);
  return response.data;
}

export async function clearChatThread(threadId) {
  const response = await axiosInstance.delete(
    `/chat/threads/${threadId}/messages`
  );
  return response.data;
}

export async function getChatUnreadCount() {
  const response = await axiosInstance.get("/chat/unread-count");
  return response.data;
}

export async function getTarotReading(payload) {
  const response = await axiosInstance.post("/tarot/reading", payload);
  return response.data;
}

export async function getPushConfig() {
  const response = await axiosInstance.get("/push/config");
  return response.data;
}

export async function savePushSubscription(subscription) {
  const response = await axiosInstance.post("/push/subscriptions", subscription);
  return response.data;
}

export async function deletePushSubscription(endpoint) {
  const response = await axiosInstance.delete("/push/subscriptions", {
    data: { endpoint },
  });
  return response.data;
}

export async function getPresetAvatars() {
  const response = await axiosInstance.get("/meta/avatars");
  return response.data;
}

export async function getTarotEnergy() {
  const response = await axiosInstance.get("/tarot/energy");
  return response.data;
}

export async function consumeTarotEnergy() {
  const response = await axiosInstance.post("/tarot/consume");
  return response.data;
}

export async function refillTarotEnergy() {
  const response = await axiosInstance.post("/tarot/refill");
  return response.data;
}

export async function getTarotLatest() {
  const response = await axiosInstance.get("/tarot/latest");
  return response.data;
}

export async function clearTarotLatest() {
  const response = await axiosInstance.delete("/tarot/latest");
  return response.data;
}

export async function getUserProfile(userId) {
  const response = await axiosInstance.get(`/users/profile/${userId}`);
  return response.data;
}

export async function updatePassword(payload) {
  const response = await axiosInstance.put("/auth/password", payload);
  return response.data;
}

export async function removeFriend(userId) {
  const response = await axiosInstance.delete(`/users/friends/${userId}`);
  return response.data;
}

export async function blockUser(userId) {
  const response = await axiosInstance.post(`/users/block/${userId}`);
  return response.data;
}

export async function unblockUser(userId) {
  const response = await axiosInstance.delete(`/users/block/${userId}`);
  return response.data;
}

export async function reportUser(userId, payload) {
  const response = await axiosInstance.post(`/users/report/${userId}`, payload);
  return response.data;
}

export async function deleteFriendRequest(requestId) {
  const response = await axiosInstance.delete(`/users/friend-request/${requestId}`);
  return response.data;
}

export async function declineFriendRequest(requestId) {
  const response = await axiosInstance.put(`/users/friend-request/${requestId}/decline`);
  return response.data;
}

export async function getAdminUsers() {
  const response = await axiosInstance.get("/admin/users");
  return response.data;
}

// payload: { days } or { permanent: true }, plus optional reason
export async function banUser(userId, payload) {
  const response = await axiosInstance.put(`/admin/users/${userId}/ban`, payload);
  return response.data;
}

export async function unbanUser(userId) {
  const response = await axiosInstance.delete(`/admin/users/${userId}/ban`);
  return response.data;
}

// Permanently deletes the signed-in account: { password } or, for accounts created with
// Google, { googleCode } from a fresh Google confirmation.
export async function deleteMyAccount(confirmation) {
  const response = await axiosInstance.delete("/users/me", { data: confirmation });
  return response.data;
}

export async function updateUserAccountType(userId, accountType) {
  const response = await axiosInstance.put(`/admin/users/${userId}/account-type`, {
    accountType,
  });
  return response.data;
}

export async function getOnlineUsersCount() {
  const response = await axiosInstance.get("/users/online-count");
  return response.data;
}

export async function sendAdminNotification(payload) {
  const response = await axiosInstance.post("/admin/notifications", payload);
  return response.data;
}

export async function getUserReports() {
  const response = await axiosInstance.get("/admin/reports");
  return response.data;
}

export async function getFeatureUsageStats() {
  const response = await axiosInstance.get("/admin/usage-stats");
  return response.data;
}

export async function getPendingReportCount() {
  const response = await axiosInstance.get("/admin/reports/pending-count");
  return response.data;
}

export async function resolveUserReport(reportId) {
  const response = await axiosInstance.post(`/admin/reports/${reportId}/resolve`);
  return response.data;
}

export async function deleteUserReport(reportId) {
  const response = await axiosInstance.delete(`/admin/reports/${reportId}`);
  return response.data;
}

export async function getAdminNotifications() {
  const response = await axiosInstance.get("/users/notifications");
  return response.data;
}

export async function deleteAdminNotification(notificationId) {
  const response = await axiosInstance.delete(`/users/notifications/${notificationId}`);
  return response.data;
}
