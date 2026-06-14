"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Trash2,
  Eye,
  EyeOff,
  ChevronDown,
  ChevronUp,
  FolderKanban,
  Globe,
  Pencil,
  Plus,
  X,
  Save,
  Hash,
  CheckCircle2,
} from "lucide-react";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { AddProjectWizard } from "@/components/add-project-wizard";

interface Project {
  id: string;
  name: string;
  keywords: string[];
  platforms: string[];
  isActive: boolean;
  showOnDashboard: boolean;
  createdAt: string;
  updatedAt: string;
}

const BASE_URL = process.env.NEXT_PUBLIC_API_URL || "/api/v1";

async function api<T>(path: string, options?: RequestInit): Promise<T> {
  const res = await fetch(`${BASE_URL}${path}`, {
    headers: { "Content-Type": "application/json" },
    ...options,
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`${res.status}: ${text}`);
  }
  return res.json() as Promise<T>;
}

export default function SourcesPage() {
  const [projects, setProjects] = useState<Project[]>([]);
  const [loading, setLoading] = useState(true);
  const [wizardOpen, setWizardOpen] = useState(false);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [editKeywords, setEditKeywords] = useState<string[]>([]);
  const [keywordInput, setKeywordInput] = useState("");
  const [editPlatforms, setEditPlatforms] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setError(null);
    try {
      const data = await api<Project[]>("/projects");
      setProjects(data);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to load projects");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const deleteProject = async (id: string) => {
    try {
      await api(`/projects/${id}`, { method: "DELETE" });
      await load();
    } catch (e) {
      console.error(e);
    }
  };

  const toggleDashboard = async (project: Project) => {
    try {
      await api(`/projects/${project.id}`, {
        method: "PATCH",
        body: JSON.stringify({
          name: project.name,
          keywords: project.keywords,
          platforms: project.platforms,
          checkIntervalMinutes: 60,
        }),
      });
      await load();
    } catch (e) {
      console.error(e);
    }
  };

  const startEdit = (project: Project) => {
    setEditingId(project.id);
    setExpandedId(project.id);
    setEditName(project.name);
    setEditKeywords([...project.keywords]);
    setEditPlatforms([...project.platforms]);
    setKeywordInput("");
  };

  const cancelEdit = () => {
    setEditingId(null);
    setExpandedId(null);
    setKeywordInput("");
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

  const saveEdit = async (id: string) => {
    setSaving(true);
    try {
      await api(`/projects/${id}`, {
        method: "PATCH",
        body: JSON.stringify({
          name: editName.trim(),
          keywords: editKeywords,
          platforms: editPlatforms,
          checkIntervalMinutes: 60,
        }),
      });
      setEditingId(null);
      setExpandedId(null);
      await load();
    } catch (e) {
      console.error(e);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">Projects</h1>
        <button
          onClick={() => setWizardOpen(true)}
          className="inline-flex items-center gap-1.5 h-9 px-4 rounded-md bg-primary text-primary-foreground text-sm font-medium hover:bg-primary/90 transition-colors"
        >
          <FolderKanban className="h-4 w-4" /> New Project
        </button>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Monitoring Projects</CardTitle>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="space-y-2">
              {Array.from({ length: 3 }).map((_, i) => (
                <Skeleton key={i} className="h-14 w-full" />
              ))}
            </div>
          ) : error ? (
            <div className="rounded-lg border border-destructive/50 bg-destructive/5 p-3 text-sm text-destructive">
              {error}
              <button onClick={load} className="ml-2 underline underline-offset-2">
                Retry
              </button>
            </div>
          ) : projects.length === 0 ? (
            <div className="text-center py-12 text-muted-foreground">
              <p className="text-sm">No projects yet.</p>
              <button
                onClick={() => setWizardOpen(true)}
                className="mt-2 text-sm text-primary hover:underline"
              >
                Create your first project
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              {projects.map((project) => {
                const isExpanded = expandedId === project.id;
                return (
                  <div
                    key={project.id}
                    className="rounded-lg border border-border overflow-hidden"
                  >
                    <div className="flex items-center justify-between p-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="rounded-md bg-primary/10 p-1.5">
                          <Globe className="h-4 w-4 text-primary" />
                        </div>
                        <div className="min-w-0">
                          <p className="text-sm font-medium truncate">{project.name}</p>
                          <div className="flex gap-1 mt-0.5">
                            {project.platforms.map((p) => (
                              <span
                                key={p}
                                className="inline-flex items-center rounded-full px-1.5 py-0.5 text-[10px] font-medium bg-muted text-muted-foreground capitalize"
                              >
                                {p}
                              </span>
                            ))}
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          onClick={() => startEdit(project)}
                          title="Edit project"
                          className="p-1.5 rounded-md hover:bg-accent text-muted-foreground hover:text-foreground"
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
                        <button
                          onClick={() => toggleDashboard(project)}
                          title={project.showOnDashboard ? "Hide from dashboard" : "Show on dashboard"}
                          className="p-1.5 rounded-md hover:bg-accent text-muted-foreground hover:text-foreground"
                        >
                          {project.showOnDashboard ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4" />}
                        </button>
                        <button
                          onClick={() => deleteProject(project.id)}
                          className="p-1.5 rounded-md hover:bg-accent text-muted-foreground hover:text-destructive"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                        <button
                          onClick={() => setExpandedId(isExpanded ? null : project.id)}
                          className="p-1.5 rounded-md hover:bg-accent text-muted-foreground hover:text-foreground"
                        >
                          {isExpanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                        </button>
                      </div>
                    </div>
                    {isExpanded && editingId === project.id ? (
                      <div className="border-t border-border px-3 py-3 space-y-3 bg-muted/30">
                        <div className="flex flex-col gap-1">
                          <label className="text-[10px] text-muted-foreground uppercase tracking-wider font-medium">Project Name</label>
                          <input
                            type="text"
                            value={editName}
                            onChange={(e) => setEditName(e.target.value)}
                            className="h-8 rounded-lg border border-input bg-background px-3 text-sm outline-none focus:border-primary/50"
                          />
                        </div>
                        <div className="flex flex-col gap-1">
                          <label className="text-[10px] text-muted-foreground uppercase tracking-wider font-medium">Keywords</label>
                          <div className="flex gap-1">
                            <input
                              type="text"
                              value={keywordInput}
                              onChange={(e) => setKeywordInput(e.target.value)}
                              onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addKeyword(); } }}
                              placeholder="Add keyword..."
                              className="h-8 flex-1 rounded-lg border border-input bg-background px-3 text-sm outline-none focus:border-primary/50"
                            />
                            <button onClick={addKeyword} disabled={!keywordInput.trim()} className="h-8 px-2 rounded-lg bg-primary text-primary-foreground text-sm disabled:opacity-50"><Plus className="h-3.5 w-3.5" /></button>
                          </div>
                          {editKeywords.length > 0 && (
                            <div className="flex flex-wrap gap-1 mt-1">
                              {editKeywords.map((kw) => (
                                <span key={kw} className="inline-flex items-center gap-1 text-xs px-2 py-0.5 rounded-full bg-primary/10 text-primary font-medium">
                                  <Hash className="h-3 w-3" />{kw}
                                  <button onClick={() => removeKeyword(kw)} className="hover:opacity-70"><X className="h-3 w-3" /></button>
                                </span>
                              ))}
                            </div>
                          )}
                        </div>
                        <div className="flex flex-col gap-1">
                          <label className="text-[10px] text-muted-foreground uppercase tracking-wider font-medium">Platforms</label>
                          <div className="flex flex-wrap gap-1.5">
                            {["telegram", "twitter", "instagram", "linkedin"].map((p) => (
                              <button
                                key={p}
                                onClick={() => togglePlatform(p)}
                                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium border transition-all ${
                                  editPlatforms.includes(p)
                                    ? "border-primary/30 bg-primary/10 text-primary"
                                    : "border-border text-muted-foreground hover:bg-accent"
                                }`}
                              >
                                {editPlatforms.includes(p) && <CheckCircle2 className="h-3 w-3" />}
                                {p}
                              </button>
                            ))}
                          </div>
                        </div>
                        <div className="flex gap-2 pt-1">
                          <button onClick={() => saveEdit(project.id)} disabled={saving || !editName.trim()} className="inline-flex items-center gap-1 h-8 px-3 rounded-lg bg-primary text-primary-foreground text-xs font-medium hover:bg-primary/90 disabled:opacity-50">
                            <Save className="h-3.5 w-3.5" /> {saving ? "Saving..." : "Save"}
                          </button>
                          <button onClick={cancelEdit} disabled={saving} className="h-8 px-3 rounded-lg border border-input text-xs font-medium hover:bg-accent disabled:opacity-50">Cancel</button>
                        </div>
                      </div>
                    ) : isExpanded ? (
                      <div className="border-t border-border px-3 py-3 space-y-2 text-sm bg-muted/30">
                        <div className="flex items-center justify-between">
                          <span className="text-muted-foreground">ID</span>
                          <span className="font-mono text-xs">{project.id}</span>
                        </div>
                        <div className="flex items-center justify-between">
                          <span className="text-muted-foreground">Dashboard</span>
                          <span>{project.showOnDashboard ? "Visible" : "Hidden"}</span>
                        </div>
                        <div className="flex items-center justify-between">
                          <span className="text-muted-foreground">Active</span>
                          <span>{project.isActive ? "Yes" : "No"}</span>
                        </div>
                        {project.keywords.length > 0 && (
                          <div>
                            <span className="text-muted-foreground block mb-1">Keywords</span>
                            <div className="flex flex-wrap gap-1">
                              {project.keywords.map((kw) => (
                                <span key={kw} className="text-xs bg-muted px-1.5 py-0.5 rounded">{kw}</span>
                              ))}
                            </div>
                          </div>
                        )}
                        <div className="flex items-center justify-between">
                          <span className="text-muted-foreground">Created</span>
                          <span>{new Date(project.createdAt).toLocaleString()}</span>
                        </div>
                      </div>
                    ) : null}
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      <AddProjectWizard
        open={wizardOpen}
        onClose={() => setWizardOpen(false)}
        onComplete={() => load()}
      />
    </div>
  );
}
