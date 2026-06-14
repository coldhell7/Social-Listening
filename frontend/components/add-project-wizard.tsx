"use client";

import { useState } from "react";
import { X, Wand2, Clock } from "lucide-react";

const PLATFORMS = ["telegram", "twitter", "instagram", "linkedin"];

const CHIP_COLORS = [
  "bg-violet-100 text-violet-700 dark:bg-violet-900/30 dark:text-violet-300",
  "bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300",
  "bg-rose-100 text-rose-700 dark:bg-rose-900/30 dark:text-rose-300",
  "bg-cyan-100 text-cyan-700 dark:bg-cyan-900/30 dark:text-cyan-300",
  "bg-lime-100 text-lime-700 dark:bg-lime-900/30 dark:text-lime-300",
  "bg-indigo-100 text-indigo-700 dark:bg-indigo-900/30 dark:text-indigo-300",
];

const BASE_URL = process.env.NEXT_PUBLIC_API_URL || "/api/v1";

interface AddProjectWizardProps {
  open: boolean;
  onClose: () => void;
  onComplete: () => void;
}

export function AddProjectWizard({ open, onClose, onComplete }: AddProjectWizardProps) {
  const [step, setStep] = useState(0);
  const [name, setName] = useState("");
  const [keywords, setKeywords] = useState<string[]>([]);
  const [keywordInput, setKeywordInput] = useState("");
  const [selectedPlatforms, setSelectedPlatforms] = useState<string[]>([]);
  const [checkInterval, setCheckInterval] = useState(60);
  const [adding, setAdding] = useState(false);

  if (!open) return null;

  const addKeyword = () => {
    const kw = keywordInput.trim();
    if (kw && !keywords.includes(kw)) {
      setKeywords([...keywords, kw]);
    }
    setKeywordInput("");
  };

  const removeKeyword = (kw: string) => {
    setKeywords(keywords.filter((k) => k !== kw));
  };

  const togglePlatform = (p: string) => {
    setSelectedPlatforms(
      selectedPlatforms.includes(p)
        ? selectedPlatforms.filter((x) => x !== p)
        : [...selectedPlatforms, p]
    );
  };

  const canNextStep0 = name.trim().length > 0;
  const canNextStep1 = selectedPlatforms.length > 0;

  const handleConfirm = async () => {
    setAdding(true);
    try {
      await fetch(`${BASE_URL}/projects`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: name.trim(), keywords, platforms: selectedPlatforms, checkIntervalMinutes: checkInterval }),
      });
      setName("");
      setKeywords([]);
      setKeywordInput("");
      setSelectedPlatforms([]);
      setCheckInterval(60);
      setStep(0);
      onComplete();
      onClose();
    } catch {
      // silent
    } finally {
      setAdding(false);
    }
  };

  const handleClose = () => {
    setName("");
    setKeywords([]);
    setKeywordInput("");
    setSelectedPlatforms([]);
    setCheckInterval(60);
    setStep(0);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50" onClick={handleClose}>
      <div className="bg-background rounded-lg shadow-xl w-full max-w-lg mx-4" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between p-4 border-b border-border">
          <div className="flex items-center gap-2">
            <Wand2 className="h-4 w-4 text-primary" />
            <h2 className="font-semibold">New Project</h2>
          </div>
          <button onClick={handleClose} className="p-1 rounded-md hover:bg-accent text-muted-foreground">
            <X className="h-4 w-4" />
          </button>
        </div>

        {step === 0 && (
          <div className="p-4 space-y-4">
            <div className="flex flex-col gap-1">
              <label className="text-xs text-muted-foreground font-medium">Project Name</label>
              <input
                type="text"
                placeholder="e.g. AI Monitoring"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="h-9 rounded-md border border-input bg-background px-3 py-1 text-sm w-full"
                autoFocus
              />
            </div>
            <div className="flex flex-col gap-1">
              <label className="text-xs text-muted-foreground font-medium">Keywords</label>
              <div className="flex gap-1">
                <input
                  type="text"
                  placeholder="Type a keyword and press + or Enter"
                  value={keywordInput}
                  onChange={(e) => setKeywordInput(e.target.value)}
                  onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addKeyword(); } }}
                  className="h-9 rounded-md border border-input bg-background px-3 py-1 text-sm flex-1 min-w-0"
                />
                <button
                  onClick={addKeyword}
                  disabled={!keywordInput.trim()}
                  className="h-9 px-3 rounded-md bg-primary text-primary-foreground text-sm font-medium hover:bg-primary/90 disabled:opacity-50 shrink-0"
                >
                  +
                </button>
              </div>
              {keywords.length === 0 ? (
                <p className="text-xs text-muted-foreground mt-1">No keywords yet. Add keywords to monitor.</p>
              ) : (
                <div className="flex flex-wrap gap-1.5 mt-2">
                  {keywords.map((kw, i) => (
                    <span
                      key={kw}
                      className={`inline-flex items-center gap-1 text-xs px-2 py-0.5 rounded-full ${CHIP_COLORS[i % CHIP_COLORS.length]}`}
                    >
                      {kw}
                      <button onClick={() => removeKeyword(kw)} className="hover:opacity-70">&times;</button>
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {step === 1 && (
          <div className="p-4 space-y-3">
            <p className="text-xs text-muted-foreground">Select which platforms to monitor for this project:</p>
            {PLATFORMS.map((p) => (
              <label
                key={p}
                className={`flex items-center gap-3 p-3 rounded-lg border cursor-pointer transition-colors ${
                  selectedPlatforms.includes(p)
                    ? "border-primary bg-primary/5"
                    : "border-border hover:bg-accent"
                }`}
              >
                <input
                  type="checkbox"
                  checked={selectedPlatforms.includes(p)}
                  onChange={() => togglePlatform(p)}
                  className="rounded"
                />
                <span className="text-sm font-medium capitalize">{p}</span>
              </label>
            ))}
            <div className="flex flex-col gap-1 mt-1">
              <label className="text-xs text-muted-foreground font-medium flex items-center gap-1">
                <Clock className="h-3 w-3" /> Check Interval
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="range"
                  min={5}
                  max={1440}
                  step={5}
                  value={checkInterval}
                  onChange={(e) => setCheckInterval(Number(e.target.value))}
                  className="flex-1 h-2 rounded-full appearance-none bg-muted cursor-pointer accent-primary [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:h-3.5 [&::-webkit-slider-thumb]:w-3.5 [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-primary"
                />
                <span className="text-xs font-semibold min-w-[4rem] text-right tabular-nums">
                  {checkInterval < 60 ? `${checkInterval}m` : `${Math.floor(checkInterval / 60)}h ${checkInterval % 60}m`}
                </span>
              </div>
            </div>
            <div className="rounded-lg border border-border p-3 bg-muted/30 mt-1">
              <p className="text-xs text-muted-foreground mb-2">Summary</p>
              <p className="text-sm font-medium">{name || "(no name)"}</p>
              <div className="flex flex-wrap gap-1 mt-1">
                {keywords.map((kw, i) => (
                  <span key={kw} className={`text-xs px-1.5 py-0.5 rounded ${CHIP_COLORS[i % CHIP_COLORS.length]}`}>{kw}</span>
                ))}
              </div>
              {selectedPlatforms.length > 0 && (
                <div className="flex gap-1 mt-2">
                  {selectedPlatforms.map((p) => (
                    <span key={p} className="text-xs bg-primary/10 text-primary px-1.5 py-0.5 rounded capitalize">{p}</span>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        <div className="flex items-center justify-between p-4 border-t border-border">
          <div className="flex gap-1">
            <div className={`h-1.5 w-6 rounded-full ${step === 0 ? "bg-primary" : "bg-muted"}`} />
            <div className={`h-1.5 w-6 rounded-full ${step === 1 ? "bg-primary" : "bg-muted"}`} />
          </div>
          <div className="flex gap-2">
            {step > 0 && (
              <button
                onClick={() => setStep(step - 1)}
                className="h-9 px-4 rounded-md border border-input text-sm font-medium hover:bg-accent"
              >
                Back
              </button>
            )}
            {step < 1 ? (
              <button
                onClick={() => setStep(step + 1)}
                disabled={step === 0 && !canNextStep0}
                className="h-9 px-4 rounded-md bg-primary text-primary-foreground text-sm font-medium hover:bg-primary/90 disabled:opacity-50"
              >
                Next
              </button>
            ) : (
              <button
                onClick={handleConfirm}
                disabled={adding || !canNextStep1}
                className="h-9 px-4 rounded-md bg-primary text-primary-foreground text-sm font-medium hover:bg-primary/90 disabled:opacity-50"
              >
                {adding ? "Creating..." : "Confirm"}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
