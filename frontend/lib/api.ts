import type { Post, AnalyticsSummary, CollectorStatus, PaginatedResponse, PostFilters, DailyStat, Project } from "./types";

const BASE_URL = process.env.NEXT_PUBLIC_API_URL || "/soul/api/v1";

async function request<T>(path: string, options?: RequestInit): Promise<T> {
  const url = `${BASE_URL}${path}`;
  try {
    const res = await fetch(url, {
      headers: { "Content-Type": "application/json" },
      ...options,
    });
    if (!res.ok) {
      const text = await res.text();
      throw new Error(`${res.status} ${res.statusText}: ${text}`);
    }
    return res.json() as Promise<T>;
  } catch (err) {
    throw err;
  }
}

// ── Posts ──

export function fetchPosts(filters: PostFilters = {}): Promise<PaginatedResponse<Post>> {
  const params = new URLSearchParams();
  if (filters.platform) params.set("platform", filters.platform);
  if (filters.keyword) params.set("keyword", filters.keyword);
  if (filters.dateFrom) params.set("date_from", filters.dateFrom);
  if (filters.dateTo) params.set("date_to", filters.dateTo);
  if (filters.page) params.set("page", String(filters.page));
  if (filters.pageSize) params.set("page_size", String(filters.pageSize));
  const qs = params.toString();
  return request<PaginatedResponse<Post>>(`/posts${qs ? `?${qs}` : ""}`);
}

// ── Analytics ──

export function fetchAnalytics(): Promise<AnalyticsSummary> {
  return request<AnalyticsSummary>("/analytics/summary");
}

export function fetchDailyStats(dateFrom?: string, dateTo?: string): Promise<DailyStat[]> {
  const params = new URLSearchParams();
  if (dateFrom) params.set("date_from", dateFrom);
  if (dateTo) params.set("date_to", dateTo);
  const qs = params.toString();
  return request<DailyStat[]>(`/analytics/daily${qs ? `?${qs}` : ""}`);
}

// ── Collectors ──

export function fetchCollectors(): Promise<CollectorStatus[]> {
  return request<CollectorStatus[]>("/collectors");
}

// ── Health ──

export function fetchHealth(): Promise<{ status: string }> {
  return request<{ status: string }>("/health");
}

export function fetchPlatformHealth(days = 7): Promise<{
  platforms: CollectorStatus[];
  trends: { platform: string; daily: Record<string, number> }[];
}> {
  return request<{
    platforms: CollectorStatus[];
    trends: { platform: string; daily: Record<string, number> }[];
  }>(`/health/platforms?days=${days}`);
}

// ── Projects ──

export function fetchProjects(): Promise<Project[]> {
  return request<Project[]>("/projects");
}

export function fetchProject(id: string): Promise<Project> {
  return request<Project>(`/projects/${id}`);
}

export function createProject(data: Partial<Project>): Promise<Project> {
  return request<Project>("/projects", {
    method: "POST",
    body: JSON.stringify(data),
  });
}

export function updateProject(id: string, data: Partial<Project>): Promise<Project> {
  return request<Project>(`/projects/${id}`, {
    method: "PATCH",
    body: JSON.stringify(data),
  });
}

export function deleteProject(id: string): Promise<void> {
  return request<void>(`/projects/${id}`, { method: "DELETE" });
}

export function fetchProjectStats(id: string, days = 30): Promise<{
  project_id: string;
  project_name: string;
  total_24h: number;
  per_platform: Record<string, number>;
  recent_count: number;
}> {
  return request<{
    project_id: string;
    project_name: string;
    total_24h: number;
    per_platform: Record<string, number>;
    recent_count: number;
  }>(`/projects/${id}/stats?days=${days}`);
}

export function collectProject(id: string, days = 30): Promise<{
  project_id: string;
  project_name: string;
  collector_statuses: Record<string, { posts_collected: number; is_running: boolean; health: string; errors: number }>;
  stats: { total_24h: number; per_platform: Record<string, number>; recent_count: number };
  recent: { total_24h: number; per_platform: Record<string, number>; recent_count: number };
}> {
  return request<{
    project_id: string;
    project_name: string;
    collector_statuses: Record<string, { posts_collected: number; is_running: boolean; health: string; errors: number }>;
    stats: { total_24h: number; per_platform: Record<string, number>; recent_count: number };
    recent: { total_24h: number; per_platform: Record<string, number>; recent_count: number };
  }>(`/projects/${id}/collect?days=${days}`, { method: "POST" });
}

// ── Settings ──

export function fetchSettings(): Promise<{ key: string; value: string }[]> {
  return request<{ key: string; value: string }[]>("/settings");
}

export function updateSetting(key: string, value: string): Promise<{ key: string; value: string }> {
  return request<{ key: string; value: string }>(`/settings/${key}`, {
    method: "PUT",
    body: JSON.stringify({ value }),
  });
}

// ── Credentials ──

export function fetchCredentials(): Promise<
  { platform: string; configured: boolean; fields: string[] }[]
> {
  return request("/credentials");
}

export function saveCredential(
  platform: string,
  fields: { key: string; value: string }[]
): Promise<any> {
  return request(`/credentials/${platform}`, {
    method: "PUT",
    body: JSON.stringify({ fields }),
  });
}

export function testCredential(
  platform: string,
  fields: { key: string; value: string }[]
): Promise<{ reachable: boolean; error?: string }> {
  return request(`/credentials/${platform}/test`, {
    method: "POST",
    body: JSON.stringify({ fields }),
  });
}

// ── Proxies ──

export function fetchProxies(): Promise<any[]> {
  return request("/proxies");
}

export function createProxy(data: any): Promise<any> {
  return request("/proxies", {
    method: "POST",
    body: JSON.stringify(data),
  });
}

export function deleteProxy(id: string): Promise<void> {
  return request<void>(`/proxies/${id}`, { method: "DELETE" });
}

export function activateProxy(id: string): Promise<any> {
  return request<any>(`/proxies/${id}/activate`, { method: "POST" });
}

export function testProxy(id: string): Promise<{ reachable: boolean; latency_ms?: number; error?: string }> {
  return request(`/proxies/${id}/test`);
}

export function testProxyDetail(id: string): Promise<{ reachable: boolean; steps: any[] }> {
  return request(`/proxies/${id}/test-detail`, { method: "POST" });
}

export function parseProxyUrl(url: string): Promise<any> {
  return request("/proxies/parse-url", {
    method: "POST",
    body: JSON.stringify({ url }),
  });
}
