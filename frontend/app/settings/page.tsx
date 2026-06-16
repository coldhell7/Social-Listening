"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Save,
  Send,
  AtSign,
  Camera,
  Briefcase,
  CheckCircle2,
  XCircle,
  Database,
  RefreshCw,
  Eye,
  EyeOff,
} from "lucide-react";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { useI18n } from "@/lib/i18n/context";
import { fetchSettings, updateSetting } from "@/lib/api";

const PLATFORMS = [
  {
    key: "telegram",
    icon: Send,
    color: "text-blue-500",
    envVars: ["TELEGRAM_API_ID", "TELEGRAM_API_HASH"],
  },
  {
    key: "twitter",
    icon: AtSign,
    color: "text-sky-500",
    envVars: ["TWITTER_USERNAME", "TWITTER_PASSWORD"],
  },
  {
    key: "instagram",
    icon: Camera,
    color: "text-pink-500",
    envVars: ["INSTAGRAM_USERNAME", "INSTAGRAM_PASSWORD"],
  },
  {
    key: "linkedin",
    icon: Briefcase,
    color: "text-blue-700",
    envVars: ["LINKEDIN_USERNAME", "LINKEDIN_PASSWORD"],
  },
];

export default function SettingsPage() {
  const { t, locale } = useI18n();
  const s = t.settings;
  const [showSample, setShowSample] = useState(true);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [collectorStatuses, setCollectorStatuses] = useState<Record<string, boolean>>({});

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const settings = await fetchSettings();
      const sampleSetting = settings.find((s) => s.key === "show_sample");
      if (sampleSetting) setShowSample(sampleSetting.value === "true");

      const healthRes = await fetch("/soul/api/v1/health/platforms?days=1");
      const healthData = await healthRes.json();
      const statusMap: Record<string, boolean> = {};
      for (const p of healthData.platforms || []) {
        statusMap[p.platform] = p.configured === true;
      }
      setCollectorStatuses(statusMap);
    } catch {
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const handleToggleSample = async () => {
    setSaving(true);
    const newValue = !showSample;
    try {
      await updateSetting("show_sample", String(newValue));
      setShowSample(newValue);
    } catch {
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6" dir={locale === "fa" ? "rtl" : "ltr"}>
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">{s.title}</h1>
          <p className="text-sm text-muted-foreground mt-0.5">
            {s.connectionGuide}
          </p>
        </div>
      </div>

      {/* Sample Data Toggle */}
      <Card className="shadow-sm">
        <CardHeader className="pb-2 pt-4 px-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              {showSample ? (
                <Eye className="h-4 w-4 text-muted-foreground" />
              ) : (
                <EyeOff className="h-4 w-4 text-muted-foreground" />
              )}
              <CardTitle className="text-sm font-semibold">{s.demoData}</CardTitle>
            </div>
            <button
              onClick={handleToggleSample}
              disabled={saving}
              className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors focus:outline-none focus:ring-2 focus:ring-ring focus:ring-offset-2 ${
                showSample ? "bg-primary" : "bg-muted"
              }`}
            >
              <span
                className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                  showSample ? "translate-x-6" : "translate-x-1"
                }`}
              />
            </button>
          </div>
        </CardHeader>
        <CardContent className="px-4 pb-4">
          <p className="text-sm text-muted-foreground">{s.demoDataDesc}</p>
        </CardContent>
      </Card>

      {/* API Credentials Guide */}
      <div>
        <h2 className="text-lg font-semibold mb-3 flex items-center gap-2">
          <Database className="h-4 w-4" />
          {s.apiCredentials}
        </h2>
        <div className="grid gap-4 md:grid-cols-2">
          {PLATFORMS.map((platform) => {
            const Icon = platform.icon;
            const configured = collectorStatuses[platform.key] === true;

            return (
              <Card key={platform.key} className={`shadow-sm overflow-hidden ${configured ? "" : "ring-1 ring-slate-300/50"}`}>
                <CardHeader className="pb-2 pt-4 px-4">
                  <div className="flex items-start justify-between">
                    <div className="flex items-center gap-2">
                      <Icon className={`h-4 w-4 ${platform.color}`} />
                      <CardTitle className="text-sm font-semibold">
                        {s[platform.key as keyof typeof s] || platform.key}
                      </CardTitle>
                    </div>
                    {loading ? (
                      <Skeleton className="h-5 w-20" />
                    ) : configured ? (
                      <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/30 px-2 py-0.5 rounded-full">
                        <CheckCircle2 className="h-3 w-3" /> {s.configured}
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 dark:text-slate-400 bg-slate-50 dark:bg-slate-950/30 px-2 py-0.5 rounded-full">
                        <XCircle className="h-3 w-3" /> {s.notConfigured}
                      </span>
                    )}
                  </div>
                </CardHeader>
                <CardContent className="px-4 pb-4">
                  <p className="text-sm text-muted-foreground mb-3">
                    {s[`${platform.key}Desc` as keyof typeof s] || ""}
                  </p>
                  <div className="space-y-1">
                    {platform.envVars.map((env) => (
                      <code
                        key={env}
                        className="block text-xs bg-muted px-2 py-1 rounded font-mono"
                      >
                        {env}=
                      </code>
                    ))}
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
        <p className="text-xs text-muted-foreground mt-3 flex items-center gap-1">
          <RefreshCw className="h-3 w-3" />
          {s.envNote}
        </p>
      </div>
    </div>
  );
}
