"use client";

import { useEffect, useState } from "react";
import {
  Activity,
  AlertCircle,
  CheckCircle2,
  RefreshCw,
  XCircle,
} from "lucide-react";
import type { CollectorStatus } from "@/lib/types";
import { fetchCollectors } from "@/lib/api";
import { relativeTime, formatNumber } from "@/lib/utils";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";

const platformLabels: Record<string, string> = {
  telegram: "Telegram",
  twitter: "Twitter",
  instagram: "Instagram",
  linkedin: "LinkedIn",
};

function HealthDot({ health }: { health: CollectorStatus["health"] }) {
  const colors: Record<string, string> = {
    healthy: "text-green-500",
    degraded: "text-yellow-500",
    down: "text-red-500",
  };
  const Icon =
    health === "healthy"
      ? CheckCircle2
      : health === "degraded"
        ? AlertCircle
        : XCircle;
  return <Icon className={`h-4 w-4 ${colors[health]}`} />;
}

function SourceCard({ status }: { status: CollectorStatus }) {
  return (
    <Card>
      <CardHeader className="pb-2">
        <div className="flex items-center justify-between">
          <CardTitle className="text-base capitalize">
            {platformLabels[status.platform] || status.platform}
          </CardTitle>
          <HealthDot health={status.health} />
        </div>
      </CardHeader>
      <CardContent>
        <div className="space-y-1.5 text-sm">
          <div className="flex items-center justify-between text-muted-foreground">
            <span>Status</span>
            <Badge
              variant={
                status.health === "healthy"
                  ? "default"
                  : status.health === "degraded"
                    ? "secondary"
                    : "outline"
              }
              className="capitalize"
            >
              {status.health}
            </Badge>
          </div>
          <div className="flex items-center justify-between text-muted-foreground">
            <span>Last run</span>
            <span>
              {status.lastRunAt ? relativeTime(status.lastRunAt) : "Never"}
            </span>
          </div>
          <div className="flex items-center justify-between text-muted-foreground">
            <span>Posts collected</span>
            <span className="font-medium text-foreground">
              {formatNumber(status.postsCollected)}
            </span>
          </div>
          <div className="flex items-center justify-between text-muted-foreground">
            <span>Errors</span>
            <span
              className={`font-medium ${status.errors > 0 ? "text-destructive" : "text-foreground"}`}
            >
              {status.errors}
            </span>
          </div>
        </div>
        {status.isRunning && (
          <div className="mt-2 flex items-center gap-1.5 text-xs text-primary">
            <Activity className="h-3 w-3 animate-pulse" />
            Collecting...
          </div>
        )}
      </CardContent>
    </Card>
  );
}

export function SourceStatus() {
  const [statuses, setStatuses] = useState<CollectorStatus[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  async function load() {
    setError(null);
    try {
      const data = await fetchCollectors();
      setStatuses(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load sources");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
    const interval = setInterval(load, 15_000);
    return () => clearInterval(interval);
  }, []);

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-lg font-semibold">Collector Status</h2>
          <p className="text-sm text-muted-foreground">
            Auto-refreshes every 15 seconds
          </p>
        </div>
        <button
          onClick={load}
          className="inline-flex items-center gap-1.5 text-sm text-primary hover:underline"
        >
          <RefreshCw className="h-4 w-4" />
          Refresh
        </button>
      </div>

      {error && (
        <div className="rounded-lg border border-destructive/50 bg-destructive/5 p-3 text-sm text-destructive">
          {error}
          <button onClick={load} className="ml-2 underline underline-offset-2">
            Retry
          </button>
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {loading
          ? Array.from({ length: 4 }).map((_, i) => (
              <Card key={i}>
                <CardHeader className="pb-2">
                  <Skeleton className="h-5 w-24" />
                </CardHeader>
                <CardContent>
                  <div className="space-y-2">
                    <Skeleton className="h-4 w-full" />
                    <Skeleton className="h-4 w-full" />
                    <Skeleton className="h-4 w-full" />
                  </div>
                </CardContent>
              </Card>
            ))
          : statuses.map((s) => <SourceCard key={s.platform} status={s} />)}
      </div>
    </div>
  );
}
