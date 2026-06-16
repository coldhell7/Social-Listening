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

export function fetchCollectors(): Promise<CollectorStatus[]> {
  return request<CollectorStatus[]>("/collectors");
}

export function fetchHealth(): Promise<{ status: string }> {
  return request<{ status: string }>("/health");
}

export function fetchPlatformHealth(days = 7): Promise<{ platforms: CollectorStatus[]; trends: { platform: string; daily: Record<string, number> }[] }> {
  return request<{ platforms: CollectorStatus[]; trends: { platform: string; daily: Record<string, number> }[] }>(`/health/platforms?days=${days}`);
}

export function fetchProjects(): Promise<Project[]> {
  return request<Project[]>("/projects");
}

export function fetchSettings(): Promise<{ key: string; value: string }[]> {
  return request<{ key: string; value: string }[]>("/settings");
}

export function updateSetting(key: string, value: string): Promise<{ key: string; value: string }> {
  return request<{ key: string; value: string }>(`/settings/${key}`, {
    method: "PUT",
    body: JSON.stringify({ value }),
  });
}
