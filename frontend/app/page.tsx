"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { RefreshCw, Search, X } from "lucide-react";
import { PostTimeline } from "@/components/timeline";
import { JalaliCalendar } from "@/components/jalali-calendar";
import { fetchProjects } from "@/lib/api";
import { formatJalali } from "@/lib/jalali";
import { useI18n } from "@/lib/i18n/context";
import type { PostFilters, Project } from "@/lib/types";

const PLATFORMS = ["", "telegram", "twitter", "instagram", "linkedin"];

export default function TimelinePage() {
  const { t, locale } = useI18n();
  const [projects, setProjects] = useState<Project[]>([]);
  const [projectId, setProjectId] = useState("");
  const [platform, setPlatform] = useState("");
  const [keyword, setKeyword] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [refreshKey, setRefreshKey] = useState(0);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    fetchProjects().then(setProjects);
  }, []);

  const selectedProject = useMemo(
    () => projects.find((p) => p.id === projectId),
    [projects, projectId]
  );

  useEffect(() => {
    if (projectId && selectedProject && selectedProject.keywords.length > 0) {
      setKeyword(selectedProject.keywords[0]);
    }
  }, [projectId]);

  const filters = useMemo<PostFilters>(
    () => ({
      platform: platform || undefined,
      keyword: keyword || undefined,
      dateFrom: dateFrom || undefined,
      dateTo: dateTo || undefined,
    }),
    [platform, keyword, dateFrom, dateTo]
  );

  const activeFilters = useMemo(() => {
    const chips: { label: string; onRemove: () => void }[] = [];
    if (selectedProject) {
      chips.push({ label: selectedProject.name, onRemove: () => { setProjectId(""); setKeyword(""); } });
    }
    if (platform) {
      chips.push({ label: platform.charAt(0).toUpperCase() + platform.slice(1), onRemove: () => setPlatform("") });
    }
    if (keyword && !selectedProject) {
      chips.push({ label: `"${keyword}"`, onRemove: () => setKeyword("") });
    }
    if (dateFrom) {
      chips.push({ label: t.filters.fromLabel.replace("{date}", formatJalali(new Date(dateFrom))), onRemove: () => setDateFrom("") });
    }
    if (dateTo) {
      chips.push({ label: t.filters.toLabel.replace("{date}", formatJalali(new Date(dateTo))), onRemove: () => setDateTo("") });
    }
    return chips;
  }, [selectedProject, platform, keyword, dateFrom, dateTo, t]);

  const handleRefresh = useCallback(() => {
    setRefreshKey((k) => k + 1);
  }, []);

  useEffect(() => {
    if (!autoRefresh) {
      if (intervalRef.current) clearInterval(intervalRef.current);
      return;
    }
    intervalRef.current = setInterval(() => setRefreshKey((k) => k + 1), 30_000);
    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current);
    };
  }, [autoRefresh]);

  return (
    <div className="space-y-4 animate-in fade-in slide-in-from-bottom-2 duration-300">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-bold">{t.timeline.title}</h1>
        <label className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <input
            type="checkbox"
            checked={autoRefresh}
            onChange={(e) => setAutoRefresh(e.target.checked)}
            className="rounded"
          />
          {t.common.autoRefresh}
        </label>
      </div>

      <div className="rounded-xl border border-border bg-card shadow-sm p-4 space-y-3">
        <div className="grid gap-3 grid-cols-1 sm:grid-cols-2 lg:grid-cols-4">
          <div className="flex flex-col gap-1">
            <label className="text-[11px] text-muted-foreground font-medium uppercase tracking-wider">{t.timeline.project}</label>
            <select
              value={projectId}
              onChange={(e) => setProjectId(e.target.value)}
              className="h-9 rounded-lg border border-input bg-background px-3 py-1 text-sm shadow-sm focus:outline-none focus:ring-1 focus:ring-ring"
            >
              <option value="">{t.timeline.allProjects}</option>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>{p.name}</option>
              ))}
            </select>
          </div>

          <div className="flex flex-col gap-1">
            <label className="text-[11px] text-muted-foreground font-medium uppercase tracking-wider">{t.timeline.platform}</label>
            <select
              value={platform}
              onChange={(e) => setPlatform(e.target.value)}
              className="h-9 rounded-lg border border-input bg-background px-3 py-1 text-sm shadow-sm focus:outline-none focus:ring-1 focus:ring-ring"
            >
              <option value="">{t.timeline.allPlatforms}</option>
              {PLATFORMS.filter(Boolean).map((p) => (
                <option key={p} value={p}>{p.charAt(0).toUpperCase() + p.slice(1)}</option>
              ))}
            </select>
          </div>

          <div className="flex flex-col gap-1">
            <label className="text-[11px] text-muted-foreground font-medium uppercase tracking-wider">{t.timeline.from}</label>
            <JalaliCalendar value={dateFrom} onChange={setDateFrom} placeholder={t.timeline.from} />
          </div>

          <div className="flex flex-col gap-1">
            <label className="text-[11px] text-muted-foreground font-medium uppercase tracking-wider">{t.timeline.to}</label>
            <JalaliCalendar value={dateTo} onChange={setDateTo} placeholder={t.timeline.to} />
          </div>
        </div>

        <div className="flex items-center gap-2">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <input
              type="text"
              value={keyword}
              onChange={(e) => setKeyword(e.target.value)}
              placeholder={selectedProject ? t.timeline.keywordFromProject.replace("{project}", selectedProject.name) : t.timeline.keywordPlaceholder}
              className="h-9 w-full rounded-lg border border-input bg-background pl-9 pr-3 py-1 text-sm shadow-sm focus:outline-none focus:ring-1 focus:ring-ring"
            />
          </div>
          <button
            onClick={handleRefresh}
            className="inline-flex items-center gap-1.5 h-9 px-4 rounded-lg bg-primary text-primary-foreground text-sm font-medium hover:bg-primary/90 transition-all active:scale-[0.97] shadow-sm"
          >
            <RefreshCw className="h-4 w-4" />
            {t.common.refresh}
          </button>
        </div>

        {activeFilters.length > 0 && (
          <div className="flex flex-wrap gap-1.5 pt-1 border-t border-border">
            <span className="text-[11px] text-muted-foreground mt-0.5">{t.timeline.activeFilters}:</span>
            {activeFilters.map((f, i) => (
              <span
                key={i}
                className="inline-flex items-center gap-1 text-xs px-2 py-0.5 rounded-full bg-primary/10 text-primary font-medium"
              >
                {f.label}
                <button onClick={f.onRemove} className="hover:opacity-70"><X className="h-3 w-3" /></button>
              </span>
            ))}
          </div>
        )}
      </div>

      <PostTimeline key={refreshKey} filters={filters} />
    </div>
  );
}
