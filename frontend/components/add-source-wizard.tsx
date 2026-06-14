"use client";

import { useCallback, useEffect, useState } from "react";
import { Plus, X, Search, ChevronLeft, ChevronRight, Check, Loader2 } from "lucide-react";

const PLATFORMS = ["telegram", "twitter", "instagram", "linkedin"];
const PLATFORM_COLORS: Record<string, string> = {
  telegram: "bg-sky-100 text-sky-800 dark:bg-sky-900/40 dark:text-sky-300",
  twitter: "bg-blue-100 text-blue-800 dark:bg-blue-900/40 dark:text-blue-300",
  instagram: "bg-pink-100 text-pink-800 dark:bg-pink-900/40 dark:text-pink-300",
  linkedin: "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300",
};

const TAG_COLORS = [
  "bg-violet-100 text-violet-800 dark:bg-violet-900/40 dark:text-violet-300",
  "bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300",
  "bg-rose-100 text-rose-800 dark:bg-rose-900/40 dark:text-rose-300",
  "bg-cyan-100 text-cyan-800 dark:bg-cyan-900/40 dark:text-cyan-300",
  "bg-lime-100 text-lime-800 dark:bg-lime-900/40 dark:text-lime-300",
  "bg-indigo-100 text-indigo-800 dark:bg-indigo-900/40 dark:text-indigo-300",
];

interface DiscoverResult {
  identifier: string;
  name: string;
  platform: string;
  posts_found: number;
  relevance: number;
}

interface SourceWizardProps {
  open: boolean;
  onClose: () => void;
  onComplete: () => void;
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

export function AddSourceWizard({ open, onClose, onComplete }: SourceWizardProps) {
  const [step, setStep] = useState(0);
  const [adding, setAdding] = useState(false);

  const [platform, setPlatform] = useState("twitter");
  const [discoverKeyword, setDiscoverKeyword] = useState("");
  const [searching, setSearching] = useState(false);
  const [discoverResults, setDiscoverResults] = useState<DiscoverResult[]>([]);
  const [selectedSource, setSelectedSource] = useState<DiscoverResult | null>(null);

  const [keywordInput, setKeywordInput] = useState("");
  const [keywords, setKeywords] = useState<string[]>([]);

  const [sourceName, setSourceName] = useState("");
  const [sourceIdentifier, setSourceIdentifier] = useState("");

  useEffect(() => {
    if (!open) {
      setStep(0);
      setPlatform("twitter");
      setDiscoverKeyword("");
      setDiscoverResults([]);
      setSelectedSource(null);
      setKeywordInput("");
      setKeywords([]);
      setSourceName("");
      setSourceIdentifier("");
    }
  }, [open]);

  const searchDiscover = useCallback(async () => {
    if (!discoverKeyword.trim()) return;
    setSearching(true);
    try {
      const data = await api<DiscoverResult[]>(
        `/discover/search?platform=${platform}&keyword=${encodeURIComponent(discoverKeyword)}`
      );
      setDiscoverResults(data);
    } catch (e) {
      console.error(e);
    } finally {
      setSearching(false);
    }
  }, [platform, discoverKeyword]);

  const addKeyword = () => {
    const kw = keywordInput.trim();
    if (!kw || keywords.includes(kw)) return;
    setKeywords([...keywords, kw]);
    setKeywordInput("");
  };

  const removeKeyword = (kw: string) => {
    setKeywords(keywords.filter((k) => k !== kw));
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter") {
      e.preventDefault();
      addKeyword();
    }
  };

  const addSource = async () => {
    setAdding(true);
    try {
      const name = sourceName || selectedSource?.name || sourceIdentifier;
      const identifier = sourceIdentifier || selectedSource?.identifier || name;
      await api("/sources", {
        method: "POST",
        body: JSON.stringify({
          platform,
          name,
          identifier,
          keywords,
          isActive: true,
          showOnDashboard: true,
        }),
      });
      onComplete();
      onClose();
    } catch (e) {
      console.error(e);
    } finally {
      setAdding(false);
    }
  };

  const steps = [
    { label: "Discover", desc: "Find sources" },
    { label: "Keywords", desc: "Add keywords" },
    { label: "Details", desc: "Name & identifier" },
    { label: "Review", desc: "Confirm" },
  ];

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
      <div className="bg-background rounded-xl shadow-2xl w-full max-w-2xl max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between p-5 border-b">
          <h2 className="text-lg font-semibold">Add Source</h2>
          <button onClick={onClose} className="p-1 rounded-md hover:bg-accent">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex gap-1 px-5 pt-4 pb-2">
          {steps.map((s, i) => (
            <div key={i} className="flex-1">
              <div className="flex items-center gap-2 mb-1">
                <div
                  className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold transition-colors ${
                    i < step
                      ? "bg-primary text-primary-foreground"
                      : i === step
                      ? "bg-primary/20 text-primary border-2 border-primary"
                      : "bg-muted text-muted-foreground"
                  }`}
                >
                  {i < step ? <Check className="h-3.5 w-3.5" /> : i + 1}
                </div>
                <div className="h-0.5 flex-1 rounded-full bg-muted">
                  <div
                    className="h-full rounded-full bg-primary transition-all"
                    style={{ width: i < step ? "100%" : "0%" }}
                  />
                </div>
              </div>
              <p className="text-[11px] font-medium text-muted-foreground truncate">{s.desc}</p>
            </div>
          ))}
        </div>

        <div className="p-5 space-y-5">
          {step === 0 && (
            <>
              <p className="text-sm text-muted-foreground">
                Pick a platform and search for sources talking about a keyword.
              </p>
              <div className="flex gap-2">
                <select
                  value={platform}
                  onChange={(e) => setPlatform(e.target.value)}
                  className="h-10 rounded-lg border border-input bg-background px-3 text-sm font-medium capitalize"
                >
                  {PLATFORMS.map((p) => (
                    <option key={p} value={p}>
                      {p.charAt(0).toUpperCase() + p.slice(1)}
                    </option>
                  ))}
                </select>
                <div className="relative flex-1">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                  <input
                    type="text"
                    placeholder={`Search ${platform} for accounts talking about...`}
                    value={discoverKeyword}
                    onChange={(e) => setDiscoverKeyword(e.target.value)}
                    onKeyDown={(e) => e.key === "Enter" && searchDiscover()}
                    className="h-10 w-full rounded-lg border border-input bg-background pl-9 pr-3 text-sm"
                  />
                </div>
                <button
                  onClick={searchDiscover}
                  disabled={searching || !discoverKeyword.trim()}
                  className="h-10 px-4 rounded-lg bg-primary text-primary-foreground text-sm font-medium hover:bg-primary/90 disabled:opacity-50 inline-flex items-center gap-1.5"
                >
                  {searching ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
                  Search
                </button>
              </div>

              {searching && (
                <div className="flex items-center justify-center py-8 text-sm text-muted-foreground">
                  <Loader2 className="h-5 w-5 animate-spin mr-2" /> Searching...
                </div>
              )}

              {!searching && discoverResults.length > 0 && (
                <div>
                  <p className="text-xs text-muted-foreground mb-2">
                    Found {discoverResults.length} accounts. Select one or skip to add manually.
                  </p>
                  <div className="space-y-1.5 max-h-52 overflow-y-auto">
                    {discoverResults.map((r) => (
                      <button
                        key={r.identifier}
                        onClick={() => {
                          setSelectedSource(r);
                          setSourceName(r.name);
                          setSourceIdentifier(r.identifier);
                        }}
                        className={`w-full flex items-center justify-between p-3 rounded-lg text-left text-sm border transition-colors ${
                          selectedSource?.identifier === r.identifier
                            ? "border-primary bg-primary/5"
                            : "border-border hover:bg-accent"
                        }`}
                      >
                        <div className="flex items-center gap-3">
                          <span className={`text-xs font-bold px-1.5 py-0.5 rounded ${PLATFORM_COLORS[platform]}`}>
                            {platform.slice(0, 2).toUpperCase()}
                          </span>
                          <div>
                            <p className="font-medium">{r.name}</p>
                            <p className="text-xs text-muted-foreground">@{r.identifier}</p>
                          </div>
                        </div>
                        <div className="text-xs text-muted-foreground text-right">
                          <p>{r.posts_found} posts</p>
                          <p>{r.relevance}% rel.</p>
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {!searching && discoverKeyword && discoverResults.length === 0 && (
                <p className="text-sm text-muted-foreground text-center py-4">
                  No results yet. Tap Search to discover sources, or skip to the next step.
                </p>
              )}
            </>
          )}

          {step === 1 && (
            <>
              <p className="text-sm text-muted-foreground">
                Add keywords to track. Press <kbd className="px-1 py-0.5 rounded bg-muted text-xs font-mono">Enter</kbd> or click
                the <Plus className="h-3 w-3 inline" /> button.
              </p>
              <div className="flex gap-2">
                <input
                  type="text"
                  placeholder="Type a keyword..."
                  value={keywordInput}
                  onChange={(e) => setKeywordInput(e.target.value)}
                  onKeyDown={handleKeyDown}
                  className="h-10 flex-1 rounded-lg border border-input bg-background px-3 text-sm"
                />
                <button
                  onClick={addKeyword}
                  disabled={!keywordInput.trim()}
                  className="h-10 w-10 rounded-lg bg-primary text-primary-foreground hover:bg-primary/90 disabled:opacity-50 flex items-center justify-center"
                >
                  <Plus className="h-5 w-5" />
                </button>
              </div>

              {keywords.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {keywords.map((kw, i) => (
                    <span
                      key={kw}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-sm font-medium ${TAG_COLORS[i % TAG_COLORS.length]}`}
                    >
                      {kw}
                      <button onClick={() => removeKeyword(kw)} className="hover:opacity-70">
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </span>
                  ))}
                </div>
              )}

              {keywords.length === 0 && (
                <p className="text-xs text-muted-foreground text-center py-4">
                  No keywords yet. Add at least one to track specific topics.
                </p>
              )}
            </>
          )}

          {step === 2 && (
            <>
              <p className="text-sm text-muted-foreground">
                Give your source a name and identifier. Pre-filled from discovery if available.
              </p>
              <div className="space-y-3">
                <div className="flex flex-col gap-1">
                  <label className="text-xs text-muted-foreground font-medium">Source Name</label>
                  <input
                    type="text"
                    placeholder="e.g. Elon Musk"
                    value={sourceName}
                    onChange={(e) => setSourceName(e.target.value)}
                    className="h-10 rounded-lg border border-input bg-background px-3 text-sm"
                  />
                </div>
                <div className="flex flex-col gap-1">
                  <label className="text-xs text-muted-foreground font-medium">Identifier (username / channel ID)</label>
                  <input
                    type="text"
                    placeholder="e.g. @elonmusk"
                    value={sourceIdentifier}
                    onChange={(e) => setSourceIdentifier(e.target.value)}
                    className="h-10 rounded-lg border border-input bg-background px-3 text-sm"
                  />
                </div>
              </div>
            </>
          )}

          {step === 3 && (
            <div className="space-y-4">
              <p className="text-sm text-muted-foreground">Review everything before adding.</p>
              <div className="bg-muted/50 rounded-lg p-4 space-y-3">
                <div className="flex items-center justify-between text-sm">
                  <span className="text-muted-foreground">Platform</span>
                  <span className={`text-xs font-bold px-2 py-0.5 rounded ${PLATFORM_COLORS[platform]}`}>
                    {platform.charAt(0).toUpperCase() + platform.slice(1)}
                  </span>
                </div>
                <div className="flex items-center justify-between text-sm">
                  <span className="text-muted-foreground">Name</span>
                  <span className="font-medium">{sourceName || selectedSource?.name || "—"}</span>
                </div>
                <div className="flex items-center justify-between text-sm">
                  <span className="text-muted-foreground">Identifier</span>
                  <span className="font-medium">{sourceIdentifier || selectedSource?.identifier || "—"}</span>
                </div>
                <div>
                  <span className="text-xs text-muted-foreground">Keywords</span>
                  {keywords.length > 0 ? (
                    <div className="flex flex-wrap gap-1.5 mt-1.5">
                      {keywords.map((kw, i) => (
                        <span
                          key={kw}
                          className={`text-xs px-2 py-1 rounded-full font-medium ${TAG_COLORS[i % TAG_COLORS.length]}`}
                        >
                          {kw}
                        </span>
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs text-muted-foreground mt-1">None</p>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>

        <div className="flex items-center justify-between p-5 border-t">
          <button
            onClick={() => (step === 0 ? onClose() : setStep(step - 1))}
            className="h-9 px-4 rounded-lg border border-input text-sm font-medium hover:bg-accent inline-flex items-center gap-1.5"
          >
            <ChevronLeft className="h-4 w-4" /> {step === 0 ? "Cancel" : "Back"}
          </button>

          {step < 3 ? (
            <button
              onClick={() => setStep(step + 1)}
              className="h-9 px-4 rounded-lg bg-primary text-primary-foreground text-sm font-medium hover:bg-primary/90 inline-flex items-center gap-1.5"
            >
              Next <ChevronRight className="h-4 w-4" />
            </button>
          ) : (
            <button
              onClick={addSource}
              disabled={adding || (!sourceName && !selectedSource)}
              className="h-9 px-4 rounded-lg bg-primary text-primary-foreground text-sm font-medium hover:bg-primary/90 disabled:opacity-50 inline-flex items-center gap-1.5"
            >
              {adding ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
              {adding ? "Adding..." : "Add Source"}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
