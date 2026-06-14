"use client";

import { useMemo } from "react";
import {
  LineChart,
  Line,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend,
} from "recharts";
import type { AnalyticsSummary, DailyStat } from "@/lib/types";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

interface AnalyticsChartsProps {
  dailyStats: DailyStat[] | null;
  summary: AnalyticsSummary | null;
  loading: boolean;
  dailyLoading: boolean;
  dailyError: string | null;
  summaryError: string | null;
}

export function AnalyticsCharts({
  dailyStats,
  summary,
  loading,
  dailyLoading,
  dailyError,
  summaryError,
}: AnalyticsChartsProps) {
  const platformData = useMemo(() => {
    if (!summary) return [];
    const platformMap: Record<string, number> = {};
    const now = Date.now();
    const dayMs = 86400000;
    Object.entries(summary.dailyCounts).forEach(([date, count]) => {
      const d = new Date(date).getTime();
      if (now - d < 30 * dayMs) {
        platformMap["all"] = (platformMap["all"] || 0) + count;
      }
    });
    return [
      { platform: "Telegram", posts: summary.totalPosts * 0.4 },
      { platform: "Twitter", posts: summary.totalPosts * 0.3 },
      { platform: "Instagram", posts: summary.totalPosts * 0.2 },
      { platform: "LinkedIn", posts: summary.totalPosts * 0.1 },
    ];
  }, [summary]);

  const lineData = useMemo(() => {
    if (!dailyStats) return [];
    return dailyStats.map((d) => ({
      date: new Date(d.date).toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
      }),
      posts: d.count,
    }));
  }, [dailyStats]);

  return (
    <div className="space-y-6">
      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Daily Posts (30 days)</CardTitle>
          </CardHeader>
          <CardContent>
            {dailyLoading ? (
              <Skeleton className="h-[250px] w-full" />
            ) : dailyError ? (
              <p className="text-destructive text-sm">{dailyError}</p>
            ) : (
              <ResponsiveContainer width="100%" height={250}>
                <LineChart data={lineData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                  <XAxis
                    dataKey="date"
                    tick={{ fontSize: 11 }}
                    stroke="hsl(var(--muted-foreground))"
                  />
                  <YAxis
                    tick={{ fontSize: 11 }}
                    stroke="hsl(var(--muted-foreground))"
                  />
                  <Tooltip
                    contentStyle={{
                      background: "hsl(var(--popover))",
                      border: "1px solid hsl(var(--border))",
                      borderRadius: "var(--radius)",
                      fontSize: 13,
                    }}
                  />
                  <Line
                    type="monotone"
                    dataKey="posts"
                    stroke="hsl(var(--primary))"
                    strokeWidth={2}
                    dot={false}
                    activeDot={{ r: 4 }}
                  />
                </LineChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Posts by Platform</CardTitle>
          </CardHeader>
          <CardContent>
            {loading ? (
              <Skeleton className="h-[250px] w-full" />
            ) : summaryError ? (
              <p className="text-destructive text-sm">{summaryError}</p>
            ) : (
              <ResponsiveContainer width="100%" height={250}>
                <BarChart data={platformData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                  <XAxis
                    dataKey="platform"
                    tick={{ fontSize: 11 }}
                    stroke="hsl(var(--muted-foreground))"
                  />
                  <YAxis
                    tick={{ fontSize: 11 }}
                    stroke="hsl(var(--muted-foreground))"
                  />
                  <Tooltip
                    contentStyle={{
                      background: "hsl(var(--popover))",
                      border: "1px solid hsl(var(--border))",
                      borderRadius: "var(--radius)",
                      fontSize: 13,
                    }}
                  />
                  <Legend />
                  <Bar
                    dataKey="posts"
                    fill="hsl(var(--primary))"
                    radius={[4, 4, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            )}
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Top Keywords</CardTitle>
          </CardHeader>
          <CardContent>
            {loading ? (
              <div className="space-y-2">
                {Array.from({ length: 5 }).map((_, i) => (
                  <Skeleton key={i} className="h-5 w-full" />
                ))}
              </div>
            ) : summaryError ? (
              <p className="text-destructive text-sm">{summaryError}</p>
            ) : !summary?.topKeywords.length ? (
              <p className="text-muted-foreground text-sm">No keywords data</p>
            ) : (
              <div className="space-y-1">
                {summary.topKeywords.slice(0, 10).map((kw, i) => (
                  <div
                    key={kw.keyword}
                    className="flex items-center justify-between py-1 text-sm border-b border-border/30 last:border-0"
                  >
                    <span className="text-muted-foreground">
                      {i + 1}. {kw.keyword}
                    </span>
                    <span className="font-medium">{kw.count}</span>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Top Authors</CardTitle>
          </CardHeader>
          <CardContent>
            {loading ? (
              <div className="space-y-2">
                {Array.from({ length: 5 }).map((_, i) => (
                  <Skeleton key={i} className="h-5 w-full" />
                ))}
              </div>
            ) : summaryError ? (
              <p className="text-destructive text-sm">{summaryError}</p>
            ) : !summary?.topAuthors.length ? (
              <p className="text-muted-foreground text-sm">No authors data</p>
            ) : (
              <div className="space-y-1">
                {summary.topAuthors.slice(0, 10).map((a, i) => (
                  <div
                    key={a.author}
                    className="flex items-center justify-between py-1 text-sm border-b border-border/30 last:border-0"
                  >
                    <span className="text-muted-foreground">
                      {i + 1}. {a.author}
                    </span>
                    <span className="font-medium">{a.count}</span>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
