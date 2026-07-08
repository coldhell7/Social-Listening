"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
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
import { fetchProjects, updateProject, deleteProject } from "@/lib/api";
import { useI18n } from "@/lib/i18n/context";
import type { Project } from "@/lib/types";

export default function SourcesPage() {
  const { t, locale, dir } = useI18n();
  const p = t.project;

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

  const load = async () => {
    setError(null);
    try {
      const data = await fetchProjects();
      setProjects(data);
    } catch (e) {
      setError(e instanceof Error ? e.message : p.failedToLoad);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleDelete = async (id: string) => {
    try {
      await deleteProject(id);
      await load();
    } catch (e) {
      console.error(e);
    }
  };

  const toggleDashboard = async (project: Project) => {
    try {
      await updateProject(project.id, {
        name: project.name,
        keywords: project.keywords,
        platforms: project.platforms,
        isActive: project.isActive,
        showOnDashboard: !project.showOnDashboard,
        checkIntervalMinutes: 60,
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

  const togglePlatform = (pl: string) => {
    setEditPlatforms(
      editPlatforms.includes(pl)
        ? editPlatforms.filter((x) => x !== pl)
        : [...editPlatforms, pl]
    );
  };

  const saveEdit = async (id: string) => {
    setSaving(true);
    try {
      await updateProject(id, {
        name: editName.trim(),
        keywords: editKeywords,
        platforms: editPlatforms,
        isActive: true,
        showOnDashboard: true,
        checkIntervalMinutes: 60,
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
    <div className="space-y-6" dir={dir}>
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">{p.title}</h1>
        <button
          onClick={() => setWizardOpen(true)}
          className="inline-flex items-center gap-1.5 h-9 px-4 rounded-md bg-primary text-primary-foreground text-sm font-medium hover:bg-primary/90 transition-colors"
        >
          <FolderKanban className="h-4 w-4" /> {p.newProject}
        </button>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-lg">{p.title}</CardTitle>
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
              <button onClick={load} className="ms-2 underline underline-offset-2">
                {p.retry}
              </button>
            </div>
          ) : projects.length === 0 ? (
            <div className="text-center py-12 text-muted-foreground">
              <p className="text-sm">{p.noProjects}</p>
              <button
                onClick={() => setWizardOpen(true)}
                className="mt-2 text-sm text-primary hover:underline"
              >
                {p.createFirstProject}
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
                          <Link
                            href={`/projects/${project.id}`}
                            className="truncate block"
                          >
                            <p className="text-sm font-medium truncate">
                              {project.name}
                            </p>
                          </Link>
                          <div className="flex gap-1 mt-0.5">
                            {project.platforms.map((pl) => (
                              <span
                                key={pl}
                                className="inline-flex items-center rounded-full px-1.5 py-0.5 text-[10px] font-medium bg-muted text-muted-foreground capitalize"
                              >
                                {pl}
                              </span>
                            ))}
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          onClick={() => startEdit(project)}
                          title={p.editProject}
                          className="p-1.5 rounded-md hover:bg-accent text-muted-foreground hover:text-foreground"
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
                        <button
                          onClick={() => toggleDashboard(project)}
                          title={
                            project.showOnDashboard
                              ? p.hideFromDashboard
                              : p.showOnDashboard
                          }
                          className="p-1.5 rounded-md hover:bg-accent text-muted-foreground hover:text-foreground"
                        >
                          {project.showOnDashboard ? (
                            <Eye className="h-4 w-4" />
                          ) : (
                            <EyeOff className="h-4 w-4" />
                          )}
                        </button>
                        <button
                          onClick={() => handleDelete(project.id)}
                          className="p-1.5 rounded-md hover:bg-accent text-muted-foreground hover:text-destructive"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                        <button
                          onClick={() =>
                            setExpandedId(
                              isExpanded ? null : project.id
                            )
                          }
                          className="p-1.5 rounded-md hover:bg-accent text-muted-foreground hover:text-foreground"
                        >
                          {isExpanded ? (
                            <ChevronUp className="h-4 w-4" />
                          ) : (
                            <ChevronDown className="h-4 w-4" />
                          )}
                        </button>
                      </div>
                    </div>
                    {isExpanded && editingId === project.id ? (
                      <div className="border-t border-border px-3 py-3 space-y-3 bg-muted/30">
                        <div className="flex flex-col gap-1">
                          <label className="text-[10px] text-muted-foreground uppercase tracking-wider font-medium">
                            {p.projectName}
                          </label>
                          <input
                            type="text"
                            value={editName}
                            onChange={(e) => setEditName(e.target.value)}
                            className="h-8 rounded-lg border border-input bg-background px-3 text-sm outline-none focus:border-primary/50"
                          />
                        </div>
                        <div className="flex flex-col gap-1">
                          <label className="text-[10px] text-muted-foreground uppercase tracking-wider font-medium">
                            {p.keywords}
                          </label>
                          <div className="flex gap-1">
                            <input
                              type="text"
                              value={keywordInput}
                              onChange={(e) =>
                                setKeywordInput(e.target.value)
                              }
                              onKeyDown={(e) => {
                                if (e.key === "Enter") {
                                  e.preventDefault();
                                  addKeyword();
                                }
                              }}
                              placeholder={p.addKeyword}
                              className="h-8 flex-1 rounded-lg border border-input bg-background px-3 text-sm outline-none focus:border-primary/50"
                            />
                            <button
                              onClick={addKeyword}
                              disabled={!keywordInput.trim()}
                              className="h-8 px-2 rounded-lg bg-primary text-primary-foreground text-sm disabled:opacity-50"
                            >
                              <Plus className="h-3.5 w-3.5" />
                            </button>
                          </div>
                          {editKeywords.length > 0 && (
                            <div className="flex flex-wrap gap-1 mt-1">
                              {editKeywords.map((kw) => (
                                <span
                                  key={kw}
                                  className="inline-flex items-center gap-1 text-xs px-2 py-0.5 rounded-full bg-primary/10 text-primary font-medium"
                                >
                                  <Hash className="h-3 w-3" />
                                  {kw}
                                  <button
                                    onClick={() => removeKeyword(kw)}
                                    className="hover:opacity-70"
                                  >
                                    <X className="h-3 w-3" />
                                  </button>
                                </span>
                              ))}
                            </div>
                          )}
                        </div>
                        <div className="flex flex-col gap-1">
                          <label className="text-[10px] text-muted-foreground uppercase tracking-wider font-medium">
                            {p.platforms}
                          </label>
                          <div className="flex flex-wrap gap-1.5">
                            {[
                              "telegram",
                              "twitter",
                              "instagram",
                              "linkedin",
                            ].map((pl) => (
                              <button
                                key={pl}
                                onClick={() => togglePlatform(pl)}
                                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-medium border transition-all ${
                                  editPlatforms.includes(pl)
                                    ? "border-primary/30 bg-primary/10 text-primary"
                                    : "border-border text-muted-foreground hover:bg-accent"
                                }`}
                              >
                                {editPlatforms.includes(pl) && (
                                  <CheckCircle2 className="h-3 w-3" />
                                )}
                                {pl}
                              </button>
                            ))}
                          </div>
                        </div>
                        <div className="flex gap-2 pt-1">
                          <button
                            onClick={() => saveEdit(project.id)}
                            disabled={saving || !editName.trim()}
                            className="inline-flex items-center gap-1 h-8 px-3 rounded-lg bg-primary text-primary-foreground text-xs font-medium hover:bg-primary/90 disabled:opacity-50"
                          >
                            <Save className="h-3.5 w-3.5" />{" "}
                            {saving ? p.saving : t.common.save}
                          </button>
                          <button
                            onClick={cancelEdit}
                            disabled={saving}
                            className="h-8 px-3 rounded-lg border border-input text-xs font-medium hover:bg-accent disabled:opacity-50"
                          >
                            {t.common.cancel}
                          </button>
                        </div>
                      </div>
                    ) : isExpanded ? (
                      <div className="border-t border-border px-3 py-3 space-y-2 text-sm bg-muted/30">
                        <div className="flex items-center justify-between">
                          <span className="text-muted-foreground">
                            {p.id}
                          </span>
                          <span className="font-mono text-xs">
                            {project.id}
                          </span>
                        </div>
                        <div className="flex items-center justify-between">
                          <span className="text-muted-foreground">
                            {p.dashboard}
                          </span>
                          <span>
                            {project.showOnDashboard
                              ? p.visible
                              : p.hidden}
                          </span>
                        </div>
                        <div className="flex items-center justify-between">
                          <span className="text-muted-foreground">
                            {p.active}
                          </span>
                          <span>
                            {project.isActive ? p.yes : p.no}
                          </span>
                        </div>
                        {project.keywords.length > 0 && (
                          <div>
                            <span className="text-muted-foreground block mb-1">
                              {p.keywords}
                            </span>
                            <div className="flex flex-wrap gap-1">
                              {project.keywords.map((kw) => (
                                <span
                                  key={kw}
                                  className="text-xs bg-muted px-1.5 py-0.5 rounded"
                                >
                                  {kw}
                                </span>
                              ))}
                            </div>
                          </div>
                        )}
                        <div className="flex items-center justify-between">
                          <span className="text-muted-foreground">
                            {p.created}
                          </span>
                          <span>
                            {new Date(project.createdAt).toLocaleString(
                              locale === "fa" ? "fa-IR" : "en-US"
                            )}
                          </span>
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
