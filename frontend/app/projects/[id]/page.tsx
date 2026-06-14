"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import {
  ArrowLeft,
  RefreshCw,
  Globe,
  AtSign,
  Send,
  Camera,
  Briefcase,
  MessageSquare,
  AlertCircle,
  CheckCircle2,
  Hash,
  Pencil,
  X,
  Save,
  Clock,
  Plus,
  Trash2,
} from "lucide-react";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { PostTimeline } from "@/components/timeline";
import type { PostFilters } from "@/lib/types";

interface Project {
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

interface CollectResult {
  project_id: string;
  project_name: string;
  collector_statuses: Record<string, { posts_collected: number; is_running: boolean; health: string; errors: number }>;
  stats: { total_24h: number; per_platform: Record<string, number>; recent_count: number };
  recent: { total_24h: number; per_platform: Record<string, number>; recent_count: number };
}

const PLATFORMS = ["telegram", "twitter", "instagram", "linkedin"];

const PLATFORM_ICONS: Record<string, React.ReactNode> = {
  twitter: <AtSign className="h-3.5 w-3.5" />,
  telegram: <Send className="h-3.5 w-3.5" />,
  instagram: <Camera className="h-3.5 w-3.5" />,
  linkedin: <Briefcase className="h-3.5 w-3.5" />,
};

const PLATFORM_COLORS: Record<string, string> = {
  telegram: "bg-sky-100 text-sky-700 border-sky-200 dark:bg-sky-950/30 dark:text-sky-300 dark:border-sky-800",
  twitter: "bg-zinc-100 text-zinc-700 border-zinc-200 dark:bg-zinc-950/30 dark:text-zinc-300 dark:border-zinc-800",
  instagram: "bg-pink-100 text-pink-700 border-pink-200 dark:bg-pink-950/30 dark:text-pink-300 dark:border-pink-800",
  linkedin: "bg-blue-100 text-blue-700 border-blue-200 dark:bg-blue-950/30 dark:text-blue-300 dark:border-blue-800",
};

const CHIP_COLORS = [
  "bg-violet-100 text-violet-700 border-violet-200 dark:bg-violet-950/30 dark:text-violet-300 dark:border-violet-800",
  "bg-amber-100 text-amber-700 border-amber-200 dark:bg-amber-950/30 dark:text-amber-300 dark:border-amber-800",
  "bg-rose-100 text-rose-700 border-rose-200 dark:bg-rose-950/30 dark:text-rose-300 dark:border-rose-800",
  "bg-cyan-100 text-cyan-700 border-cyan-200 dark:bg-cyan-950/30 dark:text-cyan-300 dark:border-cyan-800",
  "bg-lime-100 text-lime-700 border-lime-200 dark:bg-lime-950/30 dark:text-lime-300 dark:border-lime-800",
  "bg-emerald-100 text-emerald-700 border-emerald-200 dark:bg-emerald-950/30 dark:text-emerald-300 dark:border-emerald-800",
];

const BASE_URL = process.env.NEXT_PUBLIC_API_URL || "/api/v1";

async function api<T>(path: string, options?: RequestInit): Promise<T> {
  const res = await fetch(`${BASE_URL}${path}`, {
    headers: { "Content-Type": "application/json" },
    ...options,
  });
  if (!res.ok) throw new Error(`${res.status}: ${await res.text()}`);
  return res.json() as Promise<T>;
}

export default function ProjectDetailPage() {
  const params = useParams();
  const projectId = params.id as string;

  const [project, setProject] = useState<Project | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [collecting, setCollecting] = useState(false);
  const [collectError, setCollectError] = useState<string | null>(null);
  const [collectSuccess, setCollectSuccess] = useState<string | null>(null);
  const [lastResult, setLastResult] = useState<CollectResult | null>(null);

  const [timelineKey, setTimelineKey] = useState(0);

  const [editing, setEditing] = useState(false);
  const [editName, setEditName] = useState("");
  const [editKeywords, setEditKeywords] = useState<string[]>([]);
  const [keywordInput, setKeywordInput] = useState("");
  const [editPlatforms, setEditPlatforms] = useState<string[]>([]);
  const [editInterval, setEditInterval] = useState(60);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const nameInputRef = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const p = await api<Project>(`/projects/${projectId}`);
      setProject(p);
      setEditName(p.name);
      setEditKeywords(p.keywords);
      setEditPlatforms(p.platforms);
      setEditInterval(p.checkIntervalMinutes);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load project");
    } finally {
      setLoading(false);
    }
  }, [projectId]);

  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    if (editing && nameInputRef.current) {
      nameInputRef.current.focus();
    }
  }, [editing]);

  const startEditing = () => {
    if (!project) return;
    setEditName(project.name);
    setEditKeywords([...project.keywords]);
    setEditPlatforms([...project.platforms]);
    setEditInterval(project.checkIntervalMinutes);
    setSaveError(null);
    setEditing(true);
  };

  const cancelEditing = () => {
    setEditing(false);
    setSaveError(null);
    if (project) {
      setEditName(project.name);
      setEditKeywords(project.keywords);
      setEditPlatforms(project.platforms);
      setEditInterval(project.checkIntervalMinutes);
    }
  };

  const saveProject = async () => {
    if (!project) return;
    setSaving(true);
    setSaveError(null);
    try {
      const updated = await api<Project>(`/projects/${projectId}`, {
        method: "PATCH",
        body: JSON.stringify({
          name: editName.trim(),
          keywords: editKeywords,
          platforms: editPlatforms,
          checkIntervalMinutes: editInterval,
        }),
      });
      setProject(updated);
      setEditing(false);
    } catch (e) {
      setSaveError(e instanceof Error ? e.message : "Save failed");
    } finally {
      setSaving(false);
    }
  };

  const addKeyword = () => {
    const kw = keywordInput.trim();
    if (kw && !editKeywords.includes(kw)) {
      setEditKeywords([...editKeywords, kw]);
    }
    setKeywordInput("");
  };

  const removeKeyword = (kw: string) => {
    setEditKeywords(editKeywords.filter((k) => k !== kw));
  };

  const togglePlatform = (p: string) => {
    setEditPlatforms(
      editPlatforms.includes(p)
        ? editPlatforms.filter((x) => x !== p)
        : [...editPlatforms, p]
    );
  };

  const timelineFilters = useMemo<PostFilters>(
    () => ({
      keyword: project?.keywords?.length ? project.keywords[0] : undefined,
      platform: undefined,
      dateFrom: new Date(Date.now() - 30 * 86400000).toISOString(),
      dateTo: undefined,
    }),
    [project?.keywords]
  );

  const fetch30Days = async () => {
    setCollecting(true);
    setCollectError(null);
    setCollectSuccess(null);
    try {
      const result = await api<CollectResult>(`/projects/${projectId}/collect?days=30`, { method: "POST" });
      setLastResult(result);

      const hasErrors = Object.values(result.collector_statuses).some(
        (s) => s.health === "unhealthy" || s.errors > 0
      );

      if (hasErrors) {
        const errorPlatforms = Object.entries(result.collector_statuses)
          .filter(([, s]) => s.health === "unhealthy" || s.errors > 0)
          .map(([p]) => p);
        setCollectError(`Issues on: ${errorPlatforms.join(", ")}`);
      } else {
        const totalPosts = result.stats?.per_platform
          ? Object.values(result.stats.per_platform).reduce((a, b) => a + b, 0)
          : 0;
        setCollectSuccess(`+${result.stats.total_24h} posts (24h), ${totalPosts} total (30d)`);
      }
      await load();
      setTimelineKey((k) => k + 1);
    } catch (e) {
      setCollectError(e instanceof Error ? e.message : "Collection failed");
    } finally {
      setCollecting(false);
    }
  };

  if (loading) {
    return (
      <div className="space-y-6 animate-fade-in">
        <Skeleton className="h-10 w-56 rounded-xl" />
        <Skeleton className="h-40 w-full rounded-2xl" />
      </div>
    );
  }

  if (error || !project) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[40vh] text-center animate-scale-in">
        <div className="rounded-full bg-destructive/10 p-4 mb-4">
          <AlertCircle className="h-8 w-8 text-destructive" />
        </div>
        <p className="text-sm text-destructive font-medium">{error || "Project not found"}</p>
        <Link href="/dashboard" className="mt-4 text-sm text-primary hover:underline inline-flex items-center gap-1.5">
          <ArrowLeft className="h-4 w-4" /> Back to Dashboard
        </Link>
      </div>
    );
  }

  const displayKeywords = editing ? editKeywords : project.keywords;
  const displayPlatforms = editing ? editPlatforms : project.platforms;

  return (
    <div className="space-y-6 animate-fade-in">

      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3 min-w-0">
          <Link
            href="/dashboard"
            className="p-2 rounded-xl hover:bg-accent text-muted-foreground shrink-0 transition-colors"
          >
            <ArrowLeft className="h-5 w-5" />
          </Link>
          <div className="min-w-0 flex-1">
            {editing ? (
              <input
                ref={nameInputRef}
                type="text"
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                className="text-xl font-bold bg-transparent border-b-2 border-primary/50 outline-none pb-0.5 w-full max-w-md transition-colors focus:border-primary"
                placeholder="Project name"
              />
            ) : (
              <h1 className="text-xl font-bold truncate">{project.name}</h1>
            )}
          </div>
        </div>

        {/* Edit / Save buttons */}
        <div className="flex items-center gap-2 shrink-0">
          {editing ? (
            <>
              <button
                onClick={cancelEditing}
                disabled={saving}
                className="inline-flex items-center gap-1.5 h-9 px-3 rounded-xl border border-border text-sm font-medium hover:bg-accent transition-all disabled:opacity-50"
              >
                <X className="h-4 w-4" /> Cancel
              </button>
              <button
                onClick={saveProject}
                disabled={saving || !editName.trim()}
                className="inline-flex items-center gap-1.5 h-9 px-4 rounded-xl bg-primary text-primary-foreground text-sm font-medium hover:bg-primary/90 transition-all disabled:opacity-50 shadow-sm"
              >
                {saving ? (
                  <RefreshCw className="h-4 w-4 animate-spin" />
                ) : (
                  <Save className="h-4 w-4" />
                )}
                {saving ? "Saving..." : "Save"}
              </button>
            </>
          ) : (
            <button
              onClick={startEditing}
              className="inline-flex items-center gap-1.5 h-9 px-3 rounded-xl border border-border text-sm font-medium hover:bg-accent hover:border-primary/30 transition-all"
            >
              <Pencil className="h-4 w-4" /> Edit
            </button>
          )}
        </div>
      </div>

      {/* Save Error */}
      {saveError && (
        <div className="flex items-start gap-2 rounded-xl border border-destructive/50 bg-destructive/5 p-3 text-sm text-destructive animate-slide-up">
          <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" />
          <span>{saveError}</span>
        </div>
      )}

      {/* Settings Card (Edit Mode) or Info Card (View Mode) */}
      <Card className="shadow-sm border-border/60 overflow-hidden animate-slide-up">
        <div className="absolute inset-0 bg-gradient-to-br from-primary/[0.02] to-transparent pointer-events-none" />
        <CardHeader className="pb-2 pt-4 px-5">
          <CardTitle className="text-sm font-semibold flex items-center gap-2">
            <Globe className="h-4 w-4 text-primary" />
            Project Settings
          </CardTitle>
        </CardHeader>
        <CardContent className="px-5 pb-5 space-y-4">
          {/* Platforms */}
          <div>
            <label className="text-xs font-medium text-muted-foreground mb-2 block">
              Platforms
            </label>
            <div className="flex flex-wrap gap-2">
              {PLATFORMS.map((p) => {
                const selected = displayPlatforms.includes(p);
                if (editing) {
                  return (
                    <button
                      key={p}
                      onClick={() => togglePlatform(p)}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium border transition-all ${
                        selected
                          ? `${PLATFORM_COLORS[p]} shadow-sm`
                          : "border-border text-muted-foreground hover:bg-accent"
                      }`}
                    >
                      {PLATFORM_ICONS[p]}
                      {p}
                      {selected ? <CheckCircle2 className="h-3 w-3" /> : <Plus className="h-3 w-3 opacity-50" />}
                    </button>
                  );
                }
                return selected ? (
                  <span
                    key={p}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium border ${PLATFORM_COLORS[p]}`}
                  >
                    {PLATFORM_ICONS[p]}
                    {p}
                  </span>
                ) : null;
              })}
            </div>
          </div>

          {/* Keywords */}
          <div>
            <label className="text-xs font-medium text-muted-foreground mb-2 block">
              Keywords
            </label>
            {editing ? (
              <div className="space-y-2">
                <div className="flex gap-2">
                  <input
                    type="text"
                    placeholder="Add keyword..."
                    value={keywordInput}
                    onChange={(e) => setKeywordInput(e.target.value)}
                    onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addKeyword(); } }}
                    className="h-9 flex-1 rounded-xl border border-input bg-background/50 px-3 py-1 text-sm outline-none focus:border-primary/50 transition-colors"
                  />
                  <button
                    onClick={addKeyword}
                    disabled={!keywordInput.trim()}
                    className="h-9 px-3 rounded-xl bg-primary text-primary-foreground text-sm font-medium hover:bg-primary/90 disabled:opacity-50 shrink-0 transition-all"
                  >
                    <Plus className="h-4 w-4" />
                  </button>
                </div>
                {editKeywords.length === 0 ? (
                  <p className="text-xs text-muted-foreground">No keywords yet.</p>
                ) : (
                  <div className="flex flex-wrap gap-1.5">
                    {editKeywords.map((kw, i) => (
                      <span
                        key={kw}
                        className={`inline-flex items-center gap-1.5 text-xs px-2.5 py-1 rounded-full border ${CHIP_COLORS[i % CHIP_COLORS.length]}`}
                      >
                        <Hash className="h-3 w-3" />
                        {kw}
                        <button
                          onClick={() => removeKeyword(kw)}
                          className="hover:bg-black/10 dark:hover:bg-white/10 rounded-full p-0.5 transition-colors"
                        >
                          <X className="h-3 w-3" />
                        </button>
                      </span>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              <div className="flex flex-wrap gap-1.5">
                {displayKeywords.length === 0 ? (
                  <p className="text-xs text-muted-foreground">No keywords defined</p>
                ) : (
                  displayKeywords.map((kw, i) => (
                    <span
                      key={kw}
                      className={`inline-flex items-center gap-1 text-xs px-2.5 py-1 rounded-full border ${CHIP_COLORS[i % CHIP_COLORS.length]}`}
                    >
                      <Hash className="h-3 w-3" />
                      {kw}
                    </span>
                  ))
                )}
              </div>
            )}
          </div>

          {/* Check Interval */}
          <div>
            <label className="text-xs font-medium text-muted-foreground mb-2 flex items-center gap-1.5">
              <Clock className="h-3.5 w-3.5" />
              Check Interval
            </label>
            {editing ? (
              <div className="flex items-center gap-3">
                <input
                  type="range"
                  min={5}
                  max={1440}
                  step={5}
                  value={editInterval}
                  onChange={(e) => setEditInterval(Number(e.target.value))}
                  className="flex-1 h-2 rounded-full appearance-none bg-muted cursor-pointer accent-primary [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:h-4 [&::-webkit-slider-thumb]:w-4 [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-primary [&::-webkit-slider-thumb]:shadow-sm [&::-webkit-slider-thumb]:cursor-pointer"
                />
                <span className="text-sm font-semibold min-w-[5rem] text-right tabular-nums">
                  {editInterval < 60 ? `${editInterval}m` : `${Math.floor(editInterval / 60)}h ${editInterval % 60}m`}
                </span>
              </div>
            ) : (
              <p className="text-sm font-medium">
                {project.checkIntervalMinutes < 60
                  ? `Every ${project.checkIntervalMinutes} minutes`
                  : `Every ${Math.floor(project.checkIntervalMinutes / 60)}h ${project.checkIntervalMinutes % 60}m`}
              </p>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Fetch + Stats card */}
      <Card className="shadow-sm border-border/60 overflow-hidden animate-slide-up">
        <div className="absolute inset-0 bg-gradient-to-br from-primary/[0.02] to-transparent pointer-events-none" />
        <CardHeader className="pb-3 pt-4 px-5">
          <div className="flex items-center justify-between">
            <CardTitle className="text-sm font-semibold flex items-center gap-2">
              <RefreshCw className="h-4 w-4 text-primary" />
              Data Collection
            </CardTitle>
            <button
              onClick={fetch30Days}
              disabled={collecting}
              className={`inline-flex items-center gap-1.5 h-9 px-4 rounded-xl text-sm font-medium transition-all active:scale-[0.97] ${
                collecting
                  ? "bg-muted text-muted-foreground cursor-not-allowed"
                  : "bg-primary text-primary-foreground hover:bg-primary/90 shadow-sm"
              }`}
            >
              <RefreshCw className={`h-4 w-4 ${collecting ? "animate-spin" : ""}`} />
              {collecting ? "Fetching..." : "Fetch Last 30 Days"}
            </button>
          </div>
        </CardHeader>
        <CardContent className="px-5 pb-5 space-y-3">
          {collectError && (
            <div className="flex items-start gap-2 rounded-xl border border-destructive/50 bg-destructive/5 p-3 text-sm text-destructive">
              <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" />
              <span>{collectError}</span>
            </div>
          )}
          {collectSuccess && (
            <div className="flex items-start gap-2 rounded-xl border border-emerald-500/30 bg-emerald-50 dark:bg-emerald-950/20 p-3 text-sm text-emerald-700 dark:text-emerald-300">
              <CheckCircle2 className="h-4 w-4 mt-0.5 shrink-0" />
              <span>{collectSuccess}</span>
            </div>
          )}

          {lastResult && (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <StatBox label="24h Posts" value={lastResult.stats.total_24h} />
              <StatBox
                label="30d Posts"
                value={
                  lastResult.recent?.per_platform
                    ? Object.values(lastResult.recent.per_platform).reduce((a, b) => a + b, 0)
                    : 0
                }
              />
              <StatBox label="Platforms" value={Object.keys(lastResult.collector_statuses).length} />
              <div className="rounded-xl border border-border/60 p-3 bg-card/50">
                <p className="text-[10px] text-muted-foreground uppercase tracking-wider font-medium">Status</p>
                {Object.values(lastResult.collector_statuses).some((s) => s.health === "unhealthy") ? (
                  <p className="text-lg font-bold mt-0.5 text-destructive">Degraded</p>
                ) : (
                  <p className="text-lg font-bold mt-0.5 text-emerald-600">Healthy</p>
                )}
              </div>
            </div>
          )}

          {!lastResult && (
            <p className="text-xs text-muted-foreground text-center py-6">
              Click &ldquo;Fetch Last 30 Days&rdquo; to collect and see stats
            </p>
          )}
        </CardContent>
      </Card>

      {/* Timeline */}
      <div className="animate-slide-up">
        <h2 className="text-sm font-semibold text-muted-foreground mb-3 flex items-center gap-2">
          <MessageSquare className="h-4 w-4" />
          Recent Posts (last 30 days)
        </h2>
        <PostTimeline key={timelineKey} filters={timelineFilters} />
      </div>
    </div>
  );
}

function StatBox({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-xl border border-border/60 p-3 bg-card/50">
      <p className="text-[10px] text-muted-foreground uppercase tracking-wider font-medium">{label}</p>
      <p className="text-2xl font-bold mt-0.5 tabular-nums">{value.toLocaleString()}</p>
    </div>
  );
}
