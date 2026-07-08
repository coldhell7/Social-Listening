"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Wand2,
  MessageSquare,
  Activity,
  BarChart3,
  Globe,
  RefreshCw,
  Sparkles,
  Hash,
  Layers,
  AtSign,
  Send,
  Camera,
  Briefcase,
} from "lucide-react";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { AddProjectWizard } from "@/components/add-project-wizard";
import { fetchProjects, fetchAnalytics, fetchProjectStats, collectProject } from "@/lib/api";
import type { Project, AnalyticsSummary } from "@/lib/types";
import { useI18n } from "@/lib/i18n/context";

interface ProjectStats {
  total_24h: number;
  per_platform: Record<string, number>;
  recent_count: number;
}

const PLATFORM_ICONS: Record<string, React.ReactNode> = {
  twitter: <AtSign className="h-3.5 w-3.5" />,
  telegram: <Send className="h-3.5 w-3.5" />,
  instagram: <Camera className="h-3.5 w-3.5" />,
  linkedin: <Briefcase className="h-3.5 w-3.5" />,
};

export default function DashboardPage() {
  const { t, locale, dir } = useI18n();
  const [projects, setProjects] = useState<Project[]>([]);
  const [summary, setSummary] = useState<AnalyticsSummary | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [wizardOpen, setWizardOpen] = useState(false);
  const [collectingId, setCollectingId] = useState<string | null>(null);
  const [projectStats, setProjectStats] = useState<Record<string, ProjectStats>>({});
  const [collectFeedback, setCollectFeedback] = useState<Record<string, string>>({});
  const [loadingStats, setLoadingStats] = useState<Record<string, boolean>>({});
  const [totalKeywords, setTotalKeywords] = useState(0);

  const load = useCallback(async () => {
    try {
      const [proj, sum] = await Promise.all([
        fetchProjects(),
        fetchAnalytics(),
      ]);
      setProjects(proj);
      setSummary(sum);
      setTotalKeywords(proj.reduce((acc, p) => acc + p.keywords.length, 0));

      const statsMap: Record<string, ProjectStats> = {};
      const loadingMap: Record<string, boolean> = {};
      for (const p of proj) {
        loadingMap[p.id] = true;
        fetchProjectStats(p.id, 1)
          .then((s) => { statsMap[p.id] = s; setProjectStats({ ...statsMap }); })
          .catch(() => {})
          .finally(() => { loadingMap[p.id] = false; setLoadingStats({ ...loadingMap }); });
      }
      setLoadingStats(loadingMap);
    } catch {
      // silent
    } finally {
      setLoaded(true);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const collectNow = async (project: Project) => {
    setCollectingId(project.id);
    setCollectFeedback((prev) => ({ ...prev, [project.id]: "" }));
    try {
      const result = await collectProject(project.id);
      const rc = result.stats.recent_count;
      setCollectFeedback((prev) => ({ ...prev, [project.id]: locale === "fa" ? `+${rc} پست` : `+${rc} posts` }));
      setProjectStats((prev) => ({
        ...prev,
        [project.id]: result.stats,
      }));
    } catch {
      setCollectFeedback((prev) => ({ ...prev, [project.id]: locale === "fa" ? "ناموفق" : "Failed" }));
    } finally {
      setCollectingId(null);
      setTimeout(() => {
        setCollectFeedback((prev) => ({ ...prev, [project.id]: "" }));
      }, 3000);
    }
  };

  const hasProjects = projects.length > 0;
  const hasData = (summary?.totalPosts ?? 0) > 0;

  if (!loaded) return null;

  if (!hasProjects) {
    return (
      <div dir={dir} className="flex flex-col items-center justify-center min-h-[60vh] text-center">
        <div className="rounded-full bg-muted p-4 mb-4">
          <Globe className="h-8 w-8 text-muted-foreground" />
        </div>
        <h1 className="text-2xl font-bold mb-2">{t.nav.dashboard}</h1>
        <p className="text-muted-foreground text-sm max-w-sm mb-6">
          {locale === "fa" ? "هنوز پروژه‌ای ایجاد نکرده‌اید. اولین پروژه خود را بسازید و مانیتورینگ شبکه‌های اجتماعی را شروع کنید." : "Your dashboard is empty. Create a project to start monitoring social media conversations."}
        </p>
        <button
          onClick={() => setWizardOpen(true)}
          className="inline-flex items-center gap-1.5 h-10 px-5 rounded-md bg-primary text-primary-foreground text-sm font-medium hover:bg-primary/90 transition-colors"
        >
          <Wand2 className="h-4 w-4" /> {t.project.newProject}
        </button>
        <AddProjectWizard open={wizardOpen} onClose={() => setWizardOpen(false)} onComplete={() => load()} />
      </div>
    );
  }

  const totalToday = summary?.dailyCounts
    ? Object.entries(summary.dailyCounts).reduce((acc, [date, count]) => {
        return date === new Date().toISOString().slice(0, 10) ? acc + count : acc;
      }, 0)
    : 0;

  const weeklyTotal = summary?.dailyCounts
    ? Object.values(summary.dailyCounts).reduce((acc, c) => acc + c, 0)
    : 0;

  return (
    <div dir={dir} className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">{t.nav.dashboard}</h1>
          <p className="text-sm text-muted-foreground mt-0.5">
            {projects.length} {locale === "fa" ? "پروژه" : `project${projects.length > 1 ? "s" : ""}`} &middot; {totalKeywords} {locale === "fa" ? "کلمه کلیدی" : `keyword${totalKeywords > 1 ? "s" : ""}`}
          </p>
        </div>
        <button
          onClick={() => setWizardOpen(true)}
          className="inline-flex items-center gap-1.5 h-10 px-4 rounded-lg bg-primary text-primary-foreground text-sm font-medium hover:bg-primary/90 shadow-sm transition-all active:scale-[0.97]"
        >
          <Wand2 className="h-4 w-4" /> {t.project.newProject}
        </button>
      </div>

      {/* Overall Stats */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <Card className="shadow-sm">
          <CardHeader className="flex flex-row items-center justify-between pb-2 pt-4 px-4">
            <CardTitle className="text-xs font-medium text-muted-foreground">{locale === "fa" ? "کل پست‌ها" : "Total Posts"}</CardTitle>
            <MessageSquare className="h-3.5 w-3.5 text-muted-foreground" />
          </CardHeader>
          <CardContent className="px-4 pb-4">
            <div className="text-2xl font-bold">{summary?.totalPosts ?? 0}</div>
          </CardContent>
        </Card>
        <Card className="shadow-sm">
          <CardHeader className="flex flex-row items-center justify-between pb-2 pt-4 px-4">
            <CardTitle className="text-xs font-medium text-muted-foreground">{locale === "fa" ? "امروز" : "Today"}</CardTitle>
            <Activity className="h-3.5 w-3.5 text-muted-foreground" />
          </CardHeader>
          <CardContent className="px-4 pb-4">
            <div className="text-2xl font-bold">{totalToday}</div>
          </CardContent>
        </Card>
        <Card className="shadow-sm">
          <CardHeader className="flex flex-row items-center justify-between pb-2 pt-4 px-4">
            <CardTitle className="text-xs font-medium text-muted-foreground">{locale === "fa" ? "این هفته" : "This Week"}</CardTitle>
            <BarChart3 className="h-3.5 w-3.5 text-muted-foreground" />
          </CardHeader>
          <CardContent className="px-4 pb-4">
            <div className="text-2xl font-bold">{weeklyTotal}</div>
          </CardContent>
        </Card>
        <Card className="shadow-sm">
          <CardHeader className="flex flex-row items-center justify-between pb-2 pt-4 px-4">
            <CardTitle className="text-xs font-medium text-muted-foreground">{locale === "fa" ? "پروژه‌ها" : "Projects"}</CardTitle>
            <Layers className="h-3.5 w-3.5 text-muted-foreground" />
          </CardHeader>
          <CardContent className="px-4 pb-4">
            <div className="text-2xl font-bold">{projects.length}</div>
          </CardContent>
        </Card>
        <Card className="shadow-sm">
          <CardHeader className="flex flex-row items-center justify-between pb-2 pt-4 px-4">
            <CardTitle className="text-xs font-medium text-muted-foreground">{locale === "fa" ? "کلمات کلیدی" : "Keywords"}</CardTitle>
            <Hash className="h-3.5 w-3.5 text-muted-foreground" />
          </CardHeader>
          <CardContent className="px-4 pb-4">
            <div className="text-2xl font-bold">{totalKeywords}</div>
          </CardContent>
        </Card>
      </div>

      {/* Project Cards */}
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {projects.map((project) => {
          const stats = projectStats[project.id];
          const loadingStatsForProject = loadingStats[project.id];
          const feedback = collectFeedback[project.id];
          const isCollecting = collectingId === project.id;

          return (
            <Link key={project.id} href={`/projects/${project.id}`} className="block">
            <Card className="shadow-sm hover:shadow-md transition-shadow overflow-hidden group cursor-pointer">
              <CardHeader className="pb-2 pt-4 px-4">
                <div className="flex items-start justify-between">
                  <div className="min-w-0 flex-1">
                    <CardTitle className="text-base font-semibold truncate">{project.name}</CardTitle>
                    <div className="flex flex-wrap gap-1 mt-1.5">
                      {project.platforms.map((p) => (
                        <span
                          key={p}
                          className="inline-flex items-center gap-1 rounded-md bg-primary/10 text-primary px-1.5 py-0.5 text-[10px] font-medium capitalize"
                        >
                          {PLATFORM_ICONS[p] || <Globe className="h-3 w-3" />}
                          {p}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>
              </CardHeader>
              <CardContent className="px-4 pb-4 space-y-3">
                {/* Keywords */}
                <div className="flex flex-wrap gap-1">
                  {project.keywords.slice(0, 6).map((kw) => (
                    <span
                      key={kw}
                      className="inline-flex items-center text-[10px] px-1.5 py-0.5 rounded-full bg-muted text-muted-foreground"
                    >
                      {kw}
                    </span>
                  ))}
                  {project.keywords.length > 6 && (
                    <span className="text-[10px] text-muted-foreground">
                      +{project.keywords.length - 6} more
                    </span>
                  )}
                </div>

                {/* Stats row */}
                <div className="flex items-center gap-4 text-xs">
                  <div className="flex items-center gap-1.5">
                    <MessageSquare className="h-3 w-3 text-muted-foreground" />
                    <span className="text-muted-foreground">{locale === "fa" ? "۲۴ ساعت:" : "24h:"}</span>
                    <span className="font-semibold tabular-nums">
                      {loadingStatsForProject ? (
                        <Skeleton className="inline-block h-3 w-6 align-middle" />
                      ) : (
                        stats?.total_24h ?? 0
                      )}
                    </span>
                  </div>
                  <div className="flex items-center gap-1">
                    <Activity className="h-3 w-3 text-muted-foreground" />
                    <span className="text-muted-foreground">{locale === "fa" ? "اخیر:" : "Recent:"}</span>
                    <span className="font-semibold tabular-nums">
                      {loadingStatsForProject ? (
                        <Skeleton className="inline-block h-3 w-6 align-middle" />
                      ) : (
                        stats?.recent_count ?? 0
                      )}
                    </span>
                  </div>
                </div>

                {/* Fetch Now button */}
                <div className="flex items-center gap-2 pt-1">
                  <button
                    onClick={() => collectNow(project)}
                    disabled={isCollecting}
                    className={`inline-flex items-center gap-1.5 h-8 px-3 rounded-lg text-xs font-medium transition-all active:scale-[0.97] ${
                      isCollecting
                        ? "bg-muted text-muted-foreground cursor-not-allowed"
                        : "bg-primary text-primary-foreground hover:bg-primary/90 shadow-sm"
                    }`}
                  >
                    <RefreshCw
                      className={`h-3.5 w-3.5 ${isCollecting ? "animate-spin" : ""}`}
                    />
                    {isCollecting ? (locale === "fa" ? "در حال دریافت..." : "Fetching...") : (locale === "fa" ? "دریافت" : "Fetch Now")}
                  </button>
                  {feedback && (
                    <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-600 dark:text-emerald-400 animate-in fade-in slide-in-from-left-1">
                      <Sparkles className="h-3 w-3" />
                      {feedback}
                    </span>
                  )}
                </div>

                {/* Per-platform breakdown (shown on hover) */}
                {stats && stats.per_platform && (
                  <div className="flex gap-2 text-[10px] text-muted-foreground pt-0.5 border-t border-border/50 opacity-0 group-hover:opacity-100 transition-opacity">
                    {Object.entries(stats.per_platform).map(([platform, count]) => (
                      <span key={platform} className="capitalize">
                        {platform}: {count}
                      </span>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
            </Link>
          );
        })}
      </div>

      <AddProjectWizard open={wizardOpen} onClose={() => setWizardOpen(false)} onComplete={() => load()} />
    </div>
  );
}
