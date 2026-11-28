import {
  User,
  VoiceDefinition,
  GenerationJob,
  Project,
  ClonedVoice,
  PricingPackage,
  CreditTransaction,
  Order,
  SystemConfig
} from '../types/index.js';

class ApiClient {
  private getToken(): string | null {
    return localStorage.getItem('gvs_auth_token');
  }

  public setToken(token: string | null) {
    if (token) {
      localStorage.setItem('gvs_auth_token', token);
    } else {
      localStorage.removeItem('gvs_auth_token');
    }
  }

  private async request<T>(endpoint: string, options: RequestInit = {}): Promise<T> {
    const headers: Record<string, string> = {
      ...(options.headers as Record<string, string>)
    };

    const token = this.getToken();
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }

    if (!(options.body instanceof FormData) && !headers['Content-Type']) {
      headers['Content-Type'] = 'application/json';
    }

    const res = await fetch(endpoint, {
      ...options,
      headers
    });

    if (!res.ok) {
      let errMsg = `Request failed (${res.status})`;
      try {
        const data = await res.json();
        errMsg = data.error || errMsg;
      } catch (e) {
        // fallback
      }
      throw new Error(errMsg);
    }

    return res.json();
  }

  // Auth
  async register(data: { name: string; email: string; password: string }): Promise<{ user: User; token: string }> {
    const res = await this.request<{ user: User; token: string }>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify(data)
    });
    this.setToken(res.token);
    return res;
  }

  async login(data: { email: string; password: string }): Promise<{ user: User; token: string }> {
    const res = await this.request<{ user: User; token: string }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify(data)
    });
    this.setToken(res.token);
    return res;
  }

  async getMe(): Promise<{ user: User }> {
    return this.request<{ user: User }>('/api/auth/me');
  }

  logout() {
    this.setToken(null);
  }

  // Voices
  async getVoices(): Promise<{ voices: VoiceDefinition[] }> {
    return this.request<{ voices: VoiceDefinition[] }>('/api/voices');
  }

  // Voice Cloning
  async getClones(): Promise<{
    clones: ClonedVoice[];
    cloningConfigured?: boolean;
    cloningProvider?: string;
    cloningModel?: string;
  }> {
    return this.request('/api/cloning');
  }

  async previewClone(formData: FormData): Promise<{
    previewAudioDataUrl: string;
    durationSeconds: number;
    model: string;
    responseId: string;
  }> {
    return this.request('/api/cloning/preview', {
      method: 'POST',
      body: formData
    });
  }

  async createClone(formData: FormData): Promise<{
    clone: ClonedVoice;
    voice?: VoiceDefinition;
    notice?: string;
  }> {
    return this.request('/api/cloning/create', {
      method: 'POST',
      body: formData
    });
  }

  async deleteClone(id: string): Promise<{ success: boolean }> {
    return this.request<{ success: boolean }>(`/api/cloning/${id}`, {
      method: 'DELETE'
    });
  }

  // Generation Jobs
  async createJob(data: {
    title: string;
    script: string;
    voiceId: string;
    projectId?: string;
    speed?: number;
    pitch?: number;
  }): Promise<{ job: GenerationJob }> {
    return this.request<{ job: GenerationJob }>('/api/jobs/create', {
      method: 'POST',
      body: JSON.stringify(data)
    });
  }

  async getJobs(): Promise<{ jobs: GenerationJob[] }> {
    return this.request<{ jobs: GenerationJob[] }>('/api/jobs');
  }

  async getJob(id: string): Promise<{ job: GenerationJob }> {
    return this.request<{ job: GenerationJob }>(`/api/jobs/${id}`);
  }

  async retryJob(id: string): Promise<{ job: GenerationJob }> {
    return this.request<{ job: GenerationJob }>(`/api/jobs/${id}/retry`, {
      method: 'POST'
    });
  }

  // Projects
  async getProjects(): Promise<{ projects: Project[] }> {
    return this.request<{ projects: Project[] }>('/api/projects');
  }

  async createProject(data: Partial<Project>): Promise<{ project: Project }> {
    return this.request<{ project: Project }>('/api/projects', {
      method: 'POST',
      body: JSON.stringify(data)
    });
  }

  async updateProject(id: string, data: Partial<Project>): Promise<{ project: Project }> {
    return this.request<{ project: Project }>(`/api/projects/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data)
    });
  }

  async deleteProject(id: string): Promise<{ success: boolean }> {
    return this.request<{ success: boolean }>(`/api/projects/${id}`, {
      method: 'DELETE'
    });
  }

  // Pricing & Credits
  async getPackages(): Promise<{ packages: PricingPackage[] }> {
    return this.request<{ packages: PricingPackage[] }>('/api/pricing/packages');
  }

  async initializeCheckout(data: {
    packageId: string;
    gateway: 'paystack' | 'flutterwave' | 'manual';
    currency: 'USD' | 'NGN';
  }): Promise<{
    order: Order;
    authorizationUrl?: string;
    reference: string;
    isSandbox: boolean;
  }> {
    return this.request('/api/pricing/checkout', {
      method: 'POST',
      body: JSON.stringify(data)
    });
  }

  async verifyPayment(reference: string): Promise<{
    success: boolean;
    order?: Order;
    creditsGranted?: number;
    newBalance?: number;
    error?: string;
  }> {
    return this.request('/api/pricing/verify', {
      method: 'POST',
      body: JSON.stringify({ reference })
    });
  }

  async getUsageHistory(): Promise<{
    transactions: CreditTransaction[];
    creditBalance: number;
    isUnlimited: boolean;
  }> {
    return this.request('/api/usage/history');
  }

  // Admin
  async getAdminOverview(): Promise<any> {
    return this.request('/api/admin/overview');
  }

  async getAdminUsers(): Promise<{ users: User[] }> {
    return this.request('/api/admin/users');
  }

  async adjustUserCredits(userId: string, amount: number, description?: string): Promise<any> {
    return this.request(`/api/admin/users/${userId}/credits`, {
      method: 'POST',
      body: JSON.stringify({ amount, description })
    });
  }

  async toggleUnlimitedUser(userId: string, isUnlimited: boolean): Promise<any> {
    return this.request(`/api/admin/users/${userId}/unlimited`, {
      method: 'POST',
      body: JSON.stringify({ isUnlimited })
    });
  }

  async getAdminSettings(): Promise<any> {
    return this.request('/api/admin/settings');
  }

  async updateAdminSettings(settings: Partial<SystemConfig & {
    googleCloudTtsApiKey?: string;
    paystackSecretKey?: string;
    flutterwaveSecretKey?: string;
  }>): Promise<any> {
    return this.request('/api/admin/settings', {
      method: 'POST',
      body: JSON.stringify(settings)
    });
  }

  async getAdminAuditLogs(): Promise<{ logs: any[] }> {
    return this.request('/api/admin/audit-logs');
  }

  getAudioDownloadUrl(job: { id: string; title?: string }, format: 'mp3' | 'wav' = 'mp3', kbps: number = 192): string {
    const safeTitle = encodeURIComponent((job.title || 'Voiceover').replace(/[^a-zA-Z0-9_\-\s]/g, '').trim() || 'Voiceover');
    return `/api/jobs/${job.id}/download?format=${format}&kbps=${kbps}&title=${safeTitle}`;
  }
}

export const api = new ApiClient();
