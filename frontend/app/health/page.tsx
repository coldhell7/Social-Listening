"use client";

import { useCallback, useEffect, useState } from "react";
import {
  RefreshCw,
  AtSign,
  Send,
  Camera,
  Briefcase,
  Globe,
  AlertCircle,
  CheckCircle2,
  Clock,
  AlertTriangle,
  XCircle,
  Database,
  Wifi,
  WifiOff,
  Unplug,
  Settings,
} from "lucide-react";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { fetchPlatformHealth, fetchHealth } from "@/lib/api";
import { useI18n } from "@/lib/i18n/context";
import type { CollectorStatus } from "@/lib/types";

interface PlatformTrend {
  platform: string;
  daily: Record<string, number>;
}

interface HealthPageData {
  platforms: CollectorStatus[];
  trends: PlatformTrend[];
}

const PLATFORM_META: Record<string, { label: string; icon: React.ReactNode; color: string }> = {
  twitter: { label: "Twitter / X", icon: <AtSign className="h-4 w-4" />, color: "text-sky-500" },
  telegram: { label: "Telegram", icon: <Send className="h-4 w-4" />, color: "text-blue-500" },
  instagram: { label: "Instagram", icon: <Camera className="h-4 w-4" />, color: "text-pink-500" },
  linkedin: { label: "LinkedIn", icon: <Briefcase className="h-4 w-4" />, color: "text-blue-700" },
};

function healthBadge(health: string, configured?: boolean) {
  if (health === "not_configured" || configured === false)
    return (
      <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-slate-950/30 px-2 py-0.5 rounded-full">
        <Settings className="h-3 w-3" /> Not Configured
      </span>
    );
  if (health === "unreachable")
    return (
      <span className="inline-flex items-center gap-1 text-xs font-medium text-rose-700 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/30 px-2 py-0.5 rounded-full">
        <Unplug className="h-3 w-3" /> Unreachable
      </span>
    );
  if (health === "healthy")
    return (
      <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/30 px-2 py-0.5 rounded-full">
        <CheckCircle2 className="h-3 w-3" /> Connected
      </span>
    );
  if (health === "degraded")
    return (
      <span className="inline-flex items-center gap-1 text-xs font-medium text-amber-700 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/30 px-2 py-0.5 rounded-full">
        <AlertTriangle className="h-3 w-3" /> Degraded
      </span>
    );
  if (health === "unhealthy")
    return (
      <span className="inline-flex items-center gap-1 text-xs font-medium text-rose-700 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/30 px-2 py-0.5 rounded-full">
        <XCircle className="h-3 w-3" /> Disconnected
      </span>
    );
  return (
    <span className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground bg-muted px-2 py-0.5 rounded-full">
      <Clock className="h-3 w-3" /> Unknown
    </span>
  );
}

export default function HealthPage() {
  const { t, locale } = useI18n();
  const s = t.health;
  const [data, setData] = useState<HealthPageData | null>(null);
  const [overall, setOverall] = useState<string>("");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const [ph, h] = await Promise.all([
        fetchPlatformHealth(7),
        fetchHealth(),
      ]);
      setData(ph);
      setOverall(h.status);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load health data");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const handleRefresh = () => {
    setRefreshing(true);
    load();
  };

  const configuredCount = data?.platforms.filter((p) => p.configured !== false).length ?? 0;
  const reachableCount = data?.platforms.filter((p) => p.reachable === true).length ?? 0;

  return (
    <div className="space-y-6" dir={locale === "fa" ? "rtl" : "ltr"}>
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">{s.title}</h1>
          <p className="text-sm text-muted-foreground mt-0.5">
            {locale === "fa" ? "وضعیت اتصال به شبکه‌های اجتماعی" : "Connection status and activity for each social media platform"}
          </p>
        </div>
        <button
          onClick={handleRefresh}
          disabled={refreshing}
          className="inline-flex items-center gap-1.5 h-10 px-4 rounded-lg bg-primary text-primary-foreground text-sm font-medium hover:bg-primary/90 shadow-sm transition-all active:scale-[0.97]"
        >
          <RefreshCw className={`h-4 w-4 ${refreshing ? "animate-spin" : ""}`} />
          {refreshing ? (locale === "fa" ? "در حال به‌روزرسانی..." : "Refreshing...") : (locale === "fa" ? "به‌روزرسانی" : "Refresh")}
        </button>
      </div>

      {/* Overall Status */}
      <div className="grid gap-3 sm:grid-cols-4">
        <Card className="shadow-sm">
          <CardHeader className="flex flex-row items-center justify-between pb-2 pt-4 px-4">
            <CardTitle className="text-xs font-medium text-muted-foreground">Service Status</CardTitle>
            <Wifi className="h-3.5 w-3.5 text-muted-foreground" />
          </CardHeader>
          <CardContent className="px-4 pb-4">
            {loading ? (
              <Skeleton className="h-6 w-20" />
            ) : overall === "ok" ? (
              <span className="inline-flex items-center gap-1.5 text-emerald-600 dark:text-emerald-400 font-semibold">
                <CheckCircle2 className="h-4 w-4" /> Operational
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 text-amber-600 dark:text-amber-400 font-semibold">
                <AlertTriangle className="h-4 w-4" /> Degraded
              </span>
            )}
          </CardContent>
        </Card>
        <Card className="shadow-sm">
          <CardHeader className="flex flex-row items-center justify-between pb-2 pt-4 px-4">
            <CardTitle className="text-xs font-medium text-muted-foreground">Configured</CardTitle>
            <Globe className="h-3.5 w-3.5 text-muted-foreground" />
          </CardHeader>
          <CardContent className="px-4 pb-4">
            <div className="text-2xl font-bold">{loading ? <Skeleton className="h-7 w-8 inline-block" /> : `${configuredCount} / ${data?.platforms.length ?? 0}`}</div>
          </CardContent>
        </Card>
        <Card className="shadow-sm">
          <CardHeader className="flex flex-row items-center justify-between pb-2 pt-4 px-4">
            <CardTitle className="text-xs font-medium text-muted-foreground">Reachable</CardTitle>
            <Wifi className="h-3.5 w-3.5 text-muted-foreground" />
          </CardHeader>
          <CardContent className="px-4 pb-4">
            <div className="text-2xl font-bold">{loading ? <Skeleton className="h-7 w-8 inline-block" /> : `${reachableCount} / ${data?.platforms.length ?? 0}`}</div>
          </CardContent>
        </Card>
        <Card className="shadow-sm">
          <CardHeader className="flex flex-row items-center justify-between pb-2 pt-4 px-4">
            <CardTitle className="text-xs font-medium text-muted-foreground">Database</CardTitle>
            <Database className="h-3.5 w-3.5 text-muted-foreground" />
          </CardHeader>
          <CardContent className="px-4 pb-4">
            {loading ? (
              <Skeleton className="h-6 w-16" />
            ) : (
              <span className="inline-flex items-center gap-1.5 text-emerald-600 dark:text-emerald-400 font-semibold">
                <CheckCircle2 className="h-4 w-4" /> Connected
              </span>
            )}
          </CardContent>
        </Card>
      </div>

      {error && (
        <div className="flex items-start gap-2 rounded-lg border border-destructive/50 bg-destructive/5 p-3 text-sm text-destructive">
          <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Platform Cards */}
      {loading ? (
        <div className="grid gap-4 md:grid-cols-2">
          {[1, 2].map((i) => (
            <Card key={i} className="shadow-sm">
              <CardHeader className="pb-2 pt-4 px-4"><Skeleton className="h-5 w-32" /></CardHeader>
              <CardContent className="px-4 pb-4 space-y-3">
                <Skeleton className="h-4 w-full" />
                <Skeleton className="h-4 w-3/4" />
                <Skeleton className="h-4 w-1/2" />
              </CardContent>
            </Card>
          ))}
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {data?.platforms.map((p) => {
            const meta = PLATFORM_META[p.platform] || { label: p.platform, icon: <Globe className="h-4 w-4" />, color: "text-muted-foreground" };
            const trend = data.trends.find((t) => t.platform === p.platform);
            const trendDays = trend ? Object.entries(trend.daily).sort() : [];
            const notConfigured = p.configured === false || p.health === "not_configured";
            const unreachable = p.health === "unreachable";

            return (
              <Card key={p.platform} className={`shadow-sm overflow-hidden ${unreachable ? "ring-1 ring-rose-500/30" : notConfigured ? "ring-1 ring-slate-300/50" : ""}`}>
                <CardHeader className="pb-2 pt-4 px-4">
                  <div className="flex items-start justify-between">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className={meta.color}>{meta.icon}</span>
                      <CardTitle className="text-sm font-semibold">{meta.label}</CardTitle>
                    </div>
                    {healthBadge(p.health, p.configured)}
                  </div>
                </CardHeader>
                <CardContent className="px-4 pb-4 space-y-3">
                  {/* Key metrics */}
                  <div className="grid grid-cols-3 gap-2">
                    <div className="rounded-md bg-muted/50 p-2">
                      <p className="text-[10px] text-muted-foreground">Posts</p>
                      <p className="text-sm font-bold tabular-nums">{p.postsCollected}</p>
                    </div>
                    <div className="rounded-md bg-muted/50 p-2">
                      <p className="text-[10px] text-muted-foreground">Errors</p>
                      <p className={`text-sm font-bold tabular-nums ${p.errors > 0 ? "text-rose-600" : ""}`}>{p.errors}</p>
                    </div>
                    <div className="rounded-md bg-muted/50 p-2">
                      <p className="text-[10px] text-muted-foreground">Latency</p>
                      <p className="text-sm font-bold tabular-nums">
                        {p.latencyMs != null ? `${p.latencyMs}ms` : "—"}
                      </p>
                    </div>
                  </div>

                  {/* Status messages */}
                  {notConfigured && (
                    <div className="flex items-start gap-1.5 rounded-md bg-slate-50 dark:bg-slate-950/20 p-2">
                      <Settings className="h-3.5 w-3.5 text-slate-500 mt-0.5 shrink-0" />
                      <span className="text-xs text-slate-600 dark:text-slate-300">
                        API credentials not configured. Add {p.platform.toUpperCase()}_USERNAME and {p.platform.toUpperCase()}_PASSWORD to .env
                      </span>
                    </div>
                  )}

                  {unreachable && (
                    <div className="flex items-start gap-1.5 rounded-md bg-rose-50 dark:bg-rose-950/20 p-2">
                      <Unplug className="h-3.5 w-3.5 text-rose-500 mt-0.5 shrink-0" />
                      <span className="text-xs text-rose-700 dark:text-rose-300">
                        Platform unreachable. {p.connectivityError === "connection_refused" ? "Connection refused — platform may be blocked." : p.connectivityError === "timeout" ? "Connection timed out." : p.connectivityError || "Network error."}
                      </span>
                    </div>
                  )}

                  {/* Last error */}
                  {p.lastError && (
                    <div className="flex items-start gap-1.5 rounded-md bg-rose-50 dark:bg-rose-950/20 p-2">
                      <AlertCircle className="h-3.5 w-3.5 text-rose-500 mt-0.5 shrink-0" />
                      <span className="text-xs text-rose-700 dark:text-rose-300 break-words">{p.lastError}</span>
                    </div>
                  )}

                  {/* Last run */}
                  {p.lastRunAt && (
                    <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
                      <Clock className="h-3 w-3" />
                      Last run: {new Date(p.lastRunAt).toLocaleString()}
                    </div>
                  )}

                  {/* Trend sparkline / daily counts */}
                  {trendDays.length > 0 && (
                    <div>
                      <p className="text-[10px] text-muted-foreground mb-1.5 font-medium">
                        Recent Activity (7 days)
                      </p>
                      <div className="flex items-end gap-1 h-10">
                        {trendDays.map(([date, count]) => {
                          const maxCount = Math.max(...trendDays.map(([, c]) => c), 1);
                          const height = Math.max(8, (count / maxCount) * 40);
                          return (
                            <div key={date} className="flex-1 flex flex-col items-center gap-0.5">
                              <span className="text-[9px] text-muted-foreground tabular-nums">{count}</span>
                              <div
                                className={`w-full rounded-sm transition-all ${
                                  count === 0
                                    ? "bg-muted"
                                    : unreachable
                                    ? "bg-rose-400"
                                    : "bg-primary/60"
                                }`}
                                style={{ height: `${height}%` }}
                              />
                              <span className="text-[8px] text-muted-foreground">
                                {date.slice(5)}
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {trendDays.length === 0 && !notConfigured && !unreachable && (
                    <div className="flex items-center gap-1.5 text-xs text-muted-foreground py-2">
                      <WifiOff className="h-3.5 w-3.5" />
                      No recent activity. Check collector configuration.
                    </div>
                  )}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
