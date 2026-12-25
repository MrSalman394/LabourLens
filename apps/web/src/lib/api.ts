const API_PROXY_BASE_URL = '/backend-api';

export interface ApiError {
  statusCode: number;
  message: string | string[];
  error?: string;
}

export class ApiClient {
  private static cachedUser: any = null;

  /**
   * Deprecated token storage shim to preserve backwards-compatibility.
   * Authentication tokens are strictly persisted via httpOnly secure cookies.
   */
  public static setTokens(_accessToken?: string, _refreshToken?: string) {
    if (typeof window !== 'undefined') {
      localStorage.removeItem('labourlens_token');
      localStorage.removeItem('labourlens_refresh_token');
    }
  }

  public static async clearTokens() {
    this.cachedUser = null;
    if (typeof window !== 'undefined') {
      localStorage.removeItem('labourlens_token');
      localStorage.removeItem('labourlens_refresh_token');
      localStorage.removeItem('labourlens_user');
      sessionStorage.removeItem('labourlens_user');
    }
    try {
      await fetch('/api/auth/logout', { method: 'POST' });
    } catch {
      // Best-effort logout
    }
  }

  public static setCurrentUser(user: any) {
    this.cachedUser = user;
    if (typeof window === 'undefined') return;
    if (user) {
      sessionStorage.setItem('labourlens_user', JSON.stringify(user));
    } else {
      sessionStorage.removeItem('labourlens_user');
    }
  }

  public static getCurrentUser(): any {
    if (this.cachedUser) return this.cachedUser;
    if (typeof window === 'undefined') return null;
    const stored = sessionStorage.getItem('labourlens_user');
    if (!stored) return null;
    try {
      this.cachedUser = JSON.parse(stored);
      return this.cachedUser;
    } catch {
      return null;
    }
  }

  /**
   * Core HTTP request handler.
   * Uses credentials: 'include' so httpOnly session cookies are automatically transmitted.
   */
  public static async request<T = any>(
    endpoint: string,
    options: RequestInit = {},
  ): Promise<T> {
    const isInternalAuthRoute = endpoint.startsWith('/api/auth') || endpoint.startsWith('/api/admin');
    const url = isInternalAuthRoute ? endpoint : `${API_PROXY_BASE_URL}${endpoint}`;

    const headers: Record<string, string> = {
      ...(options.headers as Record<string, string>),
    };

    if (!(options.body instanceof FormData) && !headers['Content-Type']) {
      headers['Content-Type'] = 'application/json';
    }

    let res = await fetch(url, {
      ...options,
      credentials: 'include',
      headers,
    });

    if (res.status === 401 && !isInternalAuthRoute && !endpoint.startsWith('/auth/')) {
      try {
        const refreshCheck = await fetch('/api/auth/me', { credentials: 'include', cache: 'no-store' });
        if (refreshCheck.ok) {
          res = await fetch(url, {
            ...options,
            credentials: 'include',
            headers,
          });
        }
      } catch {
        // Ignore refresh fallback failure and let normal 401 error handling run
      }
    }

    if (!res.ok) {
      let errorData: any;
      try {
        errorData = await res.json();
      } catch {
        errorData = { message: res.statusText || 'Network response was not ok' };
      }
      const message = Array.isArray(errorData.message)
        ? errorData.message.join(', ')
        : errorData.message || 'An error occurred';
      throw new Error(message);
    }

    // 204 No Content
    if (res.status === 204) {
      return {} as T;
    }

    return res.json();
  }

  // --- Auth Methods ---
  public static async login(cnic: string, password: string, rememberMe: boolean = false) {
    const data = await this.request('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ cnic, password, rememberMe }),
    });
    if (data?.user) {
      this.setCurrentUser(data.user);
    }
    return data;
  }

  public static async registerWorker(data: any) {
    const res = await this.request('/api/auth/register/worker', {
      method: 'POST',
      body: JSON.stringify(data),
    });
    if (res?.user) {
      this.setCurrentUser(res.user);
    }
    return res;
  }

  public static async registerEmployer(data: any) {
    const res = await this.request('/api/auth/register/employer', {
      method: 'POST',
      body: JSON.stringify(data),
    });
    if (res?.user) {
      this.setCurrentUser(res.user);
    }
    return res;
  }

  public static async logout() {
    await this.clearTokens();
  }

  public static async getMe() {
    try {
      const res = await this.request('/api/auth/me');
      if (res?.user) {
        this.setCurrentUser(res.user);
        return res.user;
      }
      return null;
    } catch {
      this.setCurrentUser(null);
      return null;
    }
  }

  public static async forgotPassword(email: string): Promise<{ message: string; developmentResetUrl?: string }> {
    return this.request('/api/auth/forgot-password', {
      method: 'POST',
      body: JSON.stringify({ email }),
    });
  }

  public static async resetPassword(data: { token: string; newPassword: string; confirmPassword: string }) {
    return this.request('/api/auth/reset-password', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  public static async updateMyProfile(data: { displayName?: string; preferredLocale?: string; profilePictureUrl?: string | null }) {
    return this.request('/auth/profile', {
      method: 'PATCH',
      body: JSON.stringify(data),
    });
  }

  public static async changeMyPassword(data: { currentPassword: string; newPassword: string; confirmNewPassword: string }) {
    return this.request('/profile/change-password', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  // --- Universal Profile Management Endpoints (All 4 Roles) ---

  public static async getCompleteProfile() {
    return this.request('/profile/me');
  }

  public static async updatePersonalProfile(data: {
    displayName?: string;
    bio?: string;
    preferredLocale?: string;
    gender?: string;
    dateOfBirth?: string;
    headline?: string;
  }) {
    return this.request('/profile/personal', {
      method: 'PATCH',
      body: JSON.stringify(data),
    });
  }

  public static async uploadAvatar(formData: FormData) {
    return this.request('/profile/avatar', {
      method: 'POST',
      body: formData,
    });
  }

  public static async removeAvatar() {
    return this.request('/profile/avatar', {
      method: 'DELETE',
    });
  }

  public static async updateProfileAddress(data: {
    streetAddress?: string;
    locality: string;
    city: string;
    province: string;
    district?: string;
    postalCode?: string;
    isExactPrivate?: boolean;
    latitude?: number;
    longitude?: number;
  }) {
    return this.request('/profile/address', {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  }

  public static async changeEmail(data: { newEmail: string; currentPassword: string }) {
    return this.request('/profile/change-email', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  public static async changePhone(data: { newPhone: string; currentPassword: string }) {
    return this.request('/profile/change-phone', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  public static async getActiveSessions() {
    return this.request('/profile/sessions');
  }

  public static async revokeSession(sessionId: string) {
    return this.request(`/profile/sessions/${sessionId}/revoke`, {
      method: 'POST',
    });
  }

  public static async revokeOtherSessions() {
    return this.request('/profile/sessions/revoke-others', {
      method: 'POST',
    });
  }

  public static async updatePrivacySettings(data: {
    hideExactAddress?: boolean;
    profileVisibility?: string;
    hideContactInfo?: boolean;
    showBio?: boolean;
    showRates?: boolean;
    showExperience?: boolean;
  }) {
    return this.request('/profile/privacy', {
      method: 'PATCH',
      body: JSON.stringify(data),
    });
  }

  public static async updateNotificationPreferences(data: {
    inApp?: boolean;
    email?: boolean;
    push?: boolean;
    account?: boolean;
    security?: boolean;
    hiring?: boolean;
    applications?: boolean;
    updates?: boolean;
    complaints?: boolean;
    messages?: boolean;
  }) {
    return this.request('/profile/notifications', {
      method: 'PATCH',
      body: JSON.stringify(data),
    });
  }

  public static async deactivateAccount(data: { currentPassword: string }) {
    return this.request('/profile/deactivate', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  public static async requestAccountDeletion(data: { currentPassword: string; reason?: string }) {
    return this.request('/profile/delete-request', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  // --- Admin Endpoints ---
  public static getAdminOverview() {
    return this.request('/api/admin/overview');
  }

  public static getAdminUsers(params: { role?: string; status?: string; search?: string; page?: number; limit?: number } = {}) {
    const searchParams = new URLSearchParams();
    if (params.role) searchParams.set('role', params.role);
    if (params.status) searchParams.set('status', params.status);
    if (params.search) searchParams.set('search', params.search);
    if (params.page) searchParams.set('page', String(params.page));
    if (params.limit) searchParams.set('limit', String(params.limit));

    const query = searchParams.toString();
    return this.request(`/api/admin/users${query ? `?${query}` : ''}`);
  }

  // --- Taxonomy Endpoints ---
  public static getCategories() {
    return this.request('/taxonomy/categories');
  }

  public static getSkills(categoryId?: string) {
    const query = categoryId ? `?categoryId=${categoryId}` : '';
    return this.request(`/taxonomy/skills${query}`);
  }

  // --- Worker Profile Endpoints ---
  public static getWorkerProfile() {
    return this.request('/workers/profile/me');
  }

  public static updateWorkerProfile(data: any) {
    return this.request('/workers/profile/me', {
      method: 'PATCH',
      body: JSON.stringify(data),
    });
  }

  public static updateWorkerPreferences(data: any) {
    return this.request('/workers/profile/me/preferences', {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  }

  public static updateWorkerSkills(skills: any[]) {
    return this.request('/workers/profile/me/skills', {
      method: 'PUT',
      body: JSON.stringify({ skills }),
    });
  }

  public static addWorkerExperience(data: any) {
    return this.request('/workers/profile/me/experiences', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  public static deleteWorkerExperience(id: string) {
    return this.request(`/workers/profile/me/experiences/${id}`, {
      method: 'DELETE',
    });
  }

  public static addWorkerQualification(data: any) {
    return this.request('/workers/profile/me/qualifications', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  public static deleteWorkerQualification(id: string) {
    return this.request(`/workers/profile/me/qualifications/${id}`, {
      method: 'DELETE',
    });
  }

  public static updateWorkerAvailability(data: any) {
    return this.request('/workers/profile/me/availability', {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  }

  public static updateWorkerPortfolio(portfolioItems: any[]) {
    return this.request('/workers/profile/me/portfolio', {
      method: 'PUT',
      body: JSON.stringify({ portfolioItems }),
    });
  }

  public static updateWorkerAddress(data: any) {
    return this.request('/workers/profile/me/address', {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  }

  // --- Employer Profile Endpoints ---
  public static getEmployerProfile() {
    return this.request('/employers/profile/me');
  }

  public static updateEmployerProfile(data: any) {
    return this.request('/employers/profile/me', {
      method: 'PATCH',
      body: JSON.stringify(data),
    });
  }

  public static updateEmployerPreferences(data: any) {
    return this.request('/employers/profile/me/preferences', {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  }

  public static updateEmployerAddress(data: any) {
    return this.request('/employers/profile/me/address', {
      method: 'PUT',
      body: JSON.stringify(data),
    });
  }

  public static listJobs(params: Record<string, string | number | undefined> = {}) {
    const search = new URLSearchParams();
    Object.entries(params).forEach(([key, value]) => {
      if (value !== undefined && value !== '') search.set(key, String(value));
    });
    return this.request(`/jobs${search.size ? `?${search.toString()}` : ''}`);
  }

  public static getJob(id: string) {
    return this.request(`/jobs/${id}`);
  }

  public static createJob(data: any) {
    return this.request('/jobs', { method: 'POST', body: JSON.stringify(data) });
  }

  public static updateJob(id: string, data: any) {
    return this.request(`/jobs/${id}`, { method: 'PUT', body: JSON.stringify(data) });
  }

  public static transitionJob(id: string, status: string) {
    return this.request(`/jobs/${id}/status`, { method: 'PATCH', body: JSON.stringify({ status }) });
  }

  public static getMyJobs() {
    return this.request('/jobs/employer/mine');
  }

  public static getEmployerJob(id: string) {
    return this.request(`/jobs/employer/${id}`);
  }

  public static getJobStats(id: string) {
    return this.request(`/jobs/employer/${id}/stats`);
  }

  public static deleteDraftJob(id: string) {
    return this.request(`/jobs/${id}`, { method: 'DELETE' });
  }

  public static getSavedJobs() {
    return this.request('/jobs/saved/me');
  }

  public static saveJob(id: string) {
    return this.request(`/jobs/${id}/save`, { method: 'POST' });
  }

  public static unsaveJob(id: string) {
    return this.request(`/jobs/${id}/save`, { method: 'DELETE' });
  }

  public static applyToJob(id: string, data: { coverMessage?: string; expectedPayMinor?: number }) {
    return this.request(`/jobs/${id}/applications`, { method: 'POST', body: JSON.stringify(data) });
  }

  public static getMyApplications() {
    return this.request('/jobs/applications/me');
  }

  public static getApplication(id: string) {
    return this.request(`/jobs/applications/${id}`);
  }

  public static withdrawApplication(id: string) {
    return this.request(`/jobs/applications/${id}`, { method: 'DELETE' });
  }

  public static getJobApplications(jobId: string) {
    return this.request(`/jobs/${jobId}/applications`);
  }

  public static reviewApplication(id: string, data: { status: string; note?: string; meetingAt?: string }) {
    return this.request(`/jobs/applications/${id}/review`, { method: 'PATCH', body: JSON.stringify(data) });
  }

  public static proposeHire(id: string, data: { agreedEngagementType: string; agreedPayPeriod: string; agreedPayMinor: number; startDate?: string; endDate?: string }) {
    return this.request(`/jobs/applications/${id}/hire`, { method: 'POST', body: JSON.stringify(data) });
  }

  public static respondToHire(id: string, status: 'ACCEPTED' | 'REJECTED') {
    return this.request(`/jobs/hires/${id}/respond`, { method: 'PATCH', body: JSON.stringify({ status }) });
  }

  public static getMyHires() {
    return this.request('/jobs/hires/me');
  }

  // --- Notifications Endpoints ---
  public static getNotifications(params: {
    page?: number;
    limit?: number;
    unreadOnly?: boolean;
    type?: string;
    category?: string;
  } = {}) {
    const search = new URLSearchParams();
    if (params.page) search.set('page', String(params.page));
    if (params.limit) search.set('limit', String(params.limit));
    if (params.unreadOnly !== undefined) search.set('unreadOnly', String(params.unreadOnly));
    if (params.type) search.set('type', params.type);
    if (params.category) search.set('category', params.category);
    const qs = search.toString();
    return this.request(`/notifications${qs ? `?${qs}` : ''}`);
  }

  public static getUnreadNotificationCount(): Promise<{ unreadCount: number }> {
    return this.request('/notifications/unread-count');
  }

  public static markNotificationRead(id: string) {
    return this.request(`/notifications/${id}/read`, { method: 'PATCH' });
  }

  public static markAllNotificationsRead() {
    return this.request('/notifications/read-all', { method: 'PATCH' });
  }

  public static deleteNotification(id: string) {
    return this.request(`/notifications/${id}`, { method: 'DELETE' });
  }

  public static getNotificationPreferences() {
    return this.request('/notifications/preferences');
  }

  // --- Messaging Endpoints ---
  public static createOrGetConversation(data: {
    jobApplicationId?: string;
    hireId?: string;
    recipientUserId?: string;
    jobPostingId?: string;
  }) {
    return this.request('/conversations', {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }

  public static getConversations(params: { page?: number; limit?: number; q?: string } = {}) {
    const search = new URLSearchParams();
    if (params.page) search.set('page', String(params.page));
    if (params.limit) search.set('limit', String(params.limit));
    if (params.q?.trim()) search.set('q', params.q.trim());
    const qs = search.toString();
    return this.request(`/conversations${qs ? `?${qs}` : ''}`);
  }

  public static getUnreadMessageCount(): Promise<{ unreadMessages: number }> {
    return this.request('/conversations/unread-count');
  }

  public static getEligibleMessagingContacts() {
    return this.request('/conversations/eligible');
  }

  public static getConversationMessages(conversationId: string, params: { page?: number; limit?: number } = {}) {
    const search = new URLSearchParams();
    if (params.page) search.set('page', String(params.page));
    if (params.limit) search.set('limit', String(params.limit));
    const qs = search.toString();
    return this.request(`/conversations/${conversationId}/messages${qs ? `?${qs}` : ''}`);
  }

  public static sendConversationMessage(conversationId: string, body: string) {
    return this.request(`/conversations/${conversationId}/messages`, {
      method: 'POST',
      body: JSON.stringify({ body }),
    });
  }

  public static markConversationRead(conversationId: string) {
    return this.request(`/conversations/${conversationId}/read`, { method: 'POST' });
  }

  public static reportConversation(
    conversationId: string,
    data: { messageId?: string; category: string; severity?: string; description: string },
  ) {
    return this.request(`/conversations/${conversationId}/report`, {
      method: 'POST',
      body: JSON.stringify(data),
    });
  }
}
