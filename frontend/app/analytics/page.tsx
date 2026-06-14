"use client";

import { useEffect, useState } from "react";
import { MessageSquare, TrendingUp, BarChart3, Activity } from "lucide-react";
import type { AnalyticsSummary, DailyStat } from "@/lib/types";
import { fetchAnalytics, fetchDailyStats } from "@/lib/api";
import { AnalyticsCharts } from "@/components/analytics-charts";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";

function StatCard({
  title,
  value,
  icon: Icon,
  trend,
}: {
  title: string;
  value: string;
  icon: React.ElementType;
  trend?: number;
}) {
  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between pb-2">
        <CardTitle className="text-sm font-medium text-muted-foreground">
          {title}
        </CardTitle>
        <Icon className="h-4 w-4 text-muted-foreground" />
      </CardHeader>
      <CardContent>
        <div className="text-2xl font-bold">{value}</div>
        {trend !== undefined && (
          <p
            className={`text-xs mt-1 ${trend >= 0 ? "text-green-600" : "text-red-600"}`}
          >
            {trend >= 0 ? "+" : ""}
            {trend}% vs yesterday
          </p>
        )}
      </CardContent>
    </Card>
  );
}

export default function AnalyticsPage() {
  const [summary, setSummary] = useState<AnalyticsSummary | null>(null);
  const [dailyStats, setDailyStats] = useState<DailyStat[] | null>(null);
  const [summaryLoading, setSummaryLoading] = useState(true);
  const [dailyLoading, setDailyLoading] = useState(true);
  const [summaryError, setSummaryError] = useState<string | null>(null);
  const [dailyError, setDailyError] = useState<string | null>(null);

  useEffect(() => {
    async function load() {
      setSummaryLoading(true);
      setDailyLoading(true);
      setSummaryError(null);
      setDailyError(null);

      try {
        const [sum, daily] = await Promise.all([
          fetchAnalytics(),
          fetchDailyStats(),
        ]);
        setSummary(sum);
        setDailyStats(daily);
      } catch (err) {
        const msg = err instanceof Error ? err.message : "Failed to load data";
        if (!summary) setSummaryError(msg);
        if (!dailyStats) setDailyError(msg);
      } finally {
        setSummaryLoading(false);
        setDailyLoading(false);
      }
    }
    load();
  }, []);

  const totalToday = summary
    ? Object.entries(summary.dailyCounts).reduce((acc, [date, count]) => {
        const today = new Date().toISOString().slice(0, 10);
        return date === today ? acc + count : acc;
      }, 0)
    : 0;

  const weeklyTotal = summary
    ? Object.entries(summary.dailyCounts).reduce((acc, [_, count]) => acc + count, 0)
    : 0;

  const avgPerDay = summary
    ? weeklyTotal / Math.max(Object.keys(summary.dailyCounts).length, 1)
    : 0;

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold">Analytics</h1>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {summaryLoading ? (
          <>
            {Array.from({ length: 4 }).map((_, i) => (
              <Card key={i}>
                <CardHeader className="pb-2">
                  <Skeleton className="h-4 w-24" />
                </CardHeader>
                <CardContent>
                  <Skeleton className="h-8 w-16" />
                </CardContent>
              </Card>
            ))}
          </>
        ) : summaryError ? (
          <div className="col-span-full text-destructive text-sm">
            {summaryError}
          </div>
        ) : (
          <>
            <StatCard
              title="Posts Today"
              value={String(totalToday)}
              icon={MessageSquare}
              trend={summary?.growthTrend}
            />
            <StatCard
              title="Active Sources"
              value="4"
              icon={Activity}
            />
            <StatCard
              title="Posts This Week"
              value={String(weeklyTotal)}
              icon={BarChart3}
            />
            <StatCard
              title="Avg per Day"
              value={avgPerDay.toFixed(1)}
              icon={TrendingUp}
            />
          </>
        )}
      </div>

      <AnalyticsCharts
        dailyStats={dailyStats}
        summary={summary}
        loading={summaryLoading}
        dailyLoading={dailyLoading}
        dailyError={dailyError}
        summaryError={summaryError}
      />
    </div>
  );
}
