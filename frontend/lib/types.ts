export interface Post {
  id: string;
  platform: "telegram" | "twitter" | "instagram" | "linkedin";
  author: string;
  text: string;
  url: string;
  publishedAt: string;
  collectedAt: string;
  likes: number;
  shares: number;
  comments: number;
  keywordMatched: string | null;
}

export interface AnalyticsSummary {
  totalPosts: number;
  dailyCounts: Record<string, number>;
  weeklyCounts: Record<string, number>;
  topKeywords: { keyword: string; count: number }[];
  topAuthors: { author: string; count: number }[];
  growthTrend: number;
}

export interface CollectorStatus {
  platform: "telegram" | "twitter" | "instagram" | "linkedin";
  isRunning: boolean;
  lastRunAt: string | null;
  postsCollected: number;
  errors: number;
  health: "healthy" | "degraded" | "unhealthy" | "unknown" | "not_configured" | "unreachable";
  lastError?: string | null;
  trends?: Record<string, number>;
  reachable?: boolean;
  latencyMs?: number | null;
  connectivityError?: string | null;
  configured?: boolean;
}

export interface PaginatedResponse<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export interface PostFilters {
  platform?: string;
  keyword?: string;
  dateFrom?: string;
  dateTo?: string;
  page?: number;
  pageSize?: number;
}

export interface DailyStat {
  date: string;
  count: number;
}

export interface Project {
  id: string;
  name: string;
  keywords: string[];
  platforms: string[];
  isActive: boolean;
  showOnDashboard: boolean;
  checkIntervalMinutes: number;
  createdAt: string;
  updatedAt: string;
}
