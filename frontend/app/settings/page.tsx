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
  Plug,
  Unplug,
  Loader2,
  Plus,
  Trash2,
  Globe,
  Shield,
  Link,
} from "lucide-react";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { useI18n } from "@/lib/i18n/context";
import { fetchSettings, updateSetting } from "@/lib/api";

const BASE = "/soul/api/v1";

const PLATFORMS = [
  { key: "telegram", label: "Telegram", icon: Send, color: "text-blue-500", fields: ["TELEGRAM_API_ID", "TELEGRAM_API_HASH"] },
  { key: "twitter", label: "Twitter / X", icon: AtSign, color: "text-sky-500", fields: ["TWITTER_USERNAME", "TWITTER_PASSWORD"] },
  { key: "instagram", label: "Instagram", icon: Camera, color: "text-pink-500", fields: ["INSTAGRAM_USERNAME", "INSTAGRAM_PASSWORD"] },
  { key: "linkedin", label: "LinkedIn", icon: Briefcase, color: "text-blue-700", fields: ["LINKEDIN_USERNAME", "LINKEDIN_PASSWORD"] },
];

interface ProxyItem {
  id: string;
  name: string;
  protocol: string;
  address: string;
  port: number;
  uuid: string | null;
  password: string | null;
  username: string | null;
  encryption: string | null;
  flow: string | null;
  network: string | null;
  is_active: boolean;
}

export default function SettingsPage() {
  const { t, locale } = useI18n();
  const s = t.settings;

  const [showSample, setShowSample] = useState(true);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [platformCreds, setPlatformCreds] = useState<Record<string, { configured: boolean; fields: string[] }>>({});
  const [proxies, setProxies] = useState<ProxyItem[]>([]);
  const [editingProxy, setEditingProxy] = useState<Partial<ProxyItem> | null>(null);
  const [showProxyForm, setShowProxyForm] = useState(false);
  const [testingProxy, setTestingProxy] = useState<string | null>(null);
  const [proxyTestResult, setProxyTestResult] = useState<Record<string, { reachable: boolean; latency_ms?: number; error?: string }>>({});
  const [dialogPlatform, setDialogPlatform] = useState<string | null>(null);
  const [dialogCreds, setDialogCreds] = useState<Record<string, string>>({});
  const [testingConn, setTestingConn] = useState(false);
  const [connResult, setConnResult] = useState<{ reachable?: boolean; error?: string } | null>(null);
  const [savingCreds, setSavingCreds] = useState(false);

  const [proxyUrl, setProxyUrl] = useState("");
  const [parsedProxy, setParsedProxy] = useState<any>(null);
  const [parsingUrl, setParsingUrl] = useState(false);
  const [quickAddName, setQuickAddName] = useState("");
  const [connSteps, setConnSteps] = useState<any[]>([]);
  const [connStepStatus, setConnStepStatus] = useState<"idle" | "connecting" | "done" | "failed">("idle");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [settings, credsRes, proxiesRes] = await Promise.all([
        fetchSettings(),
        fetch(`${BASE}/credentials`).then(r => r.json()),
        fetch(`${BASE}/proxies`).then(r => r.json()),
      ]);
      const sampleSetting = settings.find((s: any) => s.key === "show_sample");
      if (sampleSetting) setShowSample(sampleSetting.value === "true");
      const credMap: Record<string, any> = {};
      for (const c of credsRes) credMap[c.platform] = c;
      setPlatformCreds(credMap);
      setProxies(proxiesRes);
    } catch {
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const handleToggleSample = async () => {
    setSaving(true);
    try {
      await updateSetting("show_sample", String(!showSample));
      setShowSample(!showSample);
    } catch {}
    setSaving(false);
  };

  const openDialog = (platform: string) => {
    setDialogPlatform(platform);
    setDialogCreds({});
    setConnResult(null);
    setTestingConn(false);
  };

  const handleTestConnection = async () => {
    if (!dialogPlatform) return;
    setTestingConn(true);
    setConnResult(null);
    try {
      const fields = Object.entries(dialogCreds).map(([key, value]) => ({ key, value }));
      const res = await fetch(`${BASE}/credentials/${dialogPlatform}/test`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ fields }),
      });
      const data = await res.json();
      setConnResult(data);
    } catch (e: any) {
      setConnResult({ reachable: false, error: e.message });
    }
    setTestingConn(false);
  };

  const handleSaveCredentials = async () => {
    if (!dialogPlatform) return;
    setSavingCreds(true);
    try {
      const fields = Object.entries(dialogCreds).map(([key, value]) => ({ key, value }));
      await fetch(`${BASE}/credentials/${dialogPlatform}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ fields }),
      });
      setDialogPlatform(null);
      load();
    } catch {}
    setSavingCreds(false);
  };

  const testProxy = async (id: string) => {
    setTestingProxy(id);
    try {
      const res = await fetch(`${BASE}/proxies/${id}/test`);
      const data = await res.json();
      setProxyTestResult(prev => ({ ...prev, [id]: data }));
    } catch {}
    setTestingProxy(null);
  };

  const saveProxy = async () => {
    if (!editingProxy?.name || !editingProxy?.address || !editingProxy?.port) return;
    try {
      await fetch(`${BASE}/proxies`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(editingProxy),
      });
      setShowProxyForm(false);
      setEditingProxy(null);
      load();
    } catch {}
  };

  const deleteProxy = async (id: string) => {
    try {
      await fetch(`${BASE}/proxies/${id}`, { method: "DELETE" });
      load();
    } catch {}
  };

  const activateProxy = async (id: string) => {
    try {
      await fetch(`${BASE}/proxies/${id}/activate`, { method: "POST" });
      load();
    } catch {}
  };

  const handleParseUrl = async () => {
    if (!proxyUrl.trim()) return;
    setParsingUrl(true);
    setParsedProxy(null);
    setConnSteps([]);
    setConnStepStatus("idle");
    try {
      const res = await fetch(`${BASE}/proxies/parse-url`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: proxyUrl.trim() }),
      });
      const data = await res.json();
      setParsedProxy(data);
      setQuickAddName(data.name || data.protocol.toUpperCase() + " @ " + data.address);
    } catch {}
    setParsingUrl(false);
  };

  const handleAddressChange = async (value: string) => {
    if (value.includes("://")) {
      try {
        const res = await fetch(`${BASE}/proxies/parse-url`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ url: value.trim() }),
        });
        if (res.ok) {
          const data = await res.json();
          setEditingProxy(prev => ({
            ...prev,
            protocol: data.protocol,
            address: data.address,
            port: data.port,
            uuid: data.uuid,
            password: data.password,
            username: data.username,
            encryption: data.encryption,
            flow: data.flow,
            network: data.network,
            name: prev?.name || data.name || "",
          }));
          return;
        }
      } catch {}
    }
    setEditingProxy(prev => ({ ...prev, address: value }));
  };

  const animateSteps = (steps: any[], done: () => void) => {
    setConnSteps([]);
    steps.forEach((step: any, i: number) => {
      setTimeout(() => {
        setConnSteps(prev => [...prev, step]);
        if (i === steps.length - 1) setTimeout(done, 600);
      }, 400 * (i + 1));
    });
  };

  const handleQuickAdd = async () => {
    if (!parsedProxy) return;
    setConnStepStatus("connecting");
    setConnSteps([]);
    try {
      const createRes = await fetch(`${BASE}/proxies`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...parsedProxy, name: quickAddName }),
      });
      const created = await createRes.json();
      const testRes = await fetch(`${BASE}/proxies/${created.id}/test-detail`, { method: "POST" });
      const testData = await testRes.json();
      if (testData.steps && testData.steps.length > 0) {
        animateSteps(testData.steps, () => {
          setConnStepStatus(testData.reachable ? "done" : "failed");
          if (testData.reachable) {
            setTimeout(() => { setParsedProxy(null); setProxyUrl(""); load(); }, 1200);
          }
        });
      } else {
        setConnStepStatus(testData.reachable ? "done" : "failed");
        if (testData.reachable) { setParsedProxy(null); setProxyUrl(""); load(); }
      }
    } catch {
      setConnStepStatus("failed");
    }
  };

  const dir = locale === "fa" ? "rtl" : "ltr";

  return (
    <div className="space-y-6" dir={dir}>
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">{s.title}</h1>
          <p className="text-sm text-muted-foreground mt-0.5">{s.connectionGuide}</p>
        </div>
      </div>

      {/* Sample Data Toggle */}
      <Card className="shadow-sm">
        <CardHeader className="pb-2 pt-4 px-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              {showSample ? <Eye className="h-4 w-4 text-muted-foreground" /> : <EyeOff className="h-4 w-4 text-muted-foreground" />}
              <CardTitle className="text-sm font-semibold">{s.demoData}</CardTitle>
            </div>
            <button
              onClick={handleToggleSample}
              disabled={saving}
              className="inline-flex items-center gap-1.5 h-9 px-4 rounded-lg bg-primary text-primary-foreground text-sm font-medium hover:bg-primary/90 transition-all shadow-sm"
            >
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : showSample ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              {showSample ? (locale === "fa" ? "پنهان کردن" : "Hide") : (locale === "fa" ? "نمایش" : "Show")}
            </button>
          </div>
        </CardHeader>
        <CardContent className="px-4 pb-4">
          <p className="text-sm text-muted-foreground">{s.demoDataDesc}</p>
        </CardContent>
      </Card>

      {/* Platform Credentials */}
      <div>
        <h2 className="text-lg font-semibold mb-3 flex items-center gap-2">
          <Shield className="h-4 w-4" />
          {s.apiCredentials}
        </h2>
        <div className="grid gap-4 md:grid-cols-2">
          {PLATFORMS.map((platform) => {
            const Icon = platform.icon;
            const cred = platformCreds[platform.key];
            const configured = cred?.configured === true;

            return (
              <Card key={platform.key} className={`shadow-sm overflow-hidden ${configured ? "" : "ring-1 ring-slate-300/50"}`}>
                <CardHeader className="pb-2 pt-4 px-4">
                  <div className="flex items-start justify-between">
                    <div className="flex items-center gap-2">
                      <Icon className={`h-4 w-4 ${platform.color}`} />
                      <CardTitle className="text-sm font-semibold">{platform.label}</CardTitle>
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
                  <button
                    onClick={() => openDialog(platform.key)}
                    className="inline-flex items-center gap-1.5 h-9 px-4 rounded-lg border border-input bg-background text-sm font-medium hover:bg-accent transition-colors"
                  >
                    <Plug className="h-4 w-4" />
                    {locale === "fa" ? "اتصال" : "Connect"}
                  </button>
                </CardContent>
              </Card>
            );
          })}
        </div>
      </div>

      {/* Connection Dialog */}
      {dialogPlatform && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50" onClick={() => setDialogPlatform(null)}>
          <div className="bg-background rounded-xl shadow-2xl border p-6 w-full max-w-md mx-4" onClick={e => e.stopPropagation()}>
            <h3 className="text-lg font-semibold mb-4">
              {PLATFORMS.find(p => p.key === dialogPlatform)?.label || dialogPlatform} - {locale === "fa" ? "اتصال" : "Connect"}
            </h3>
            <div className="space-y-3">
              {PLATFORMS.find(p => p.key === dialogPlatform)?.fields.map(field => (
                <div key={field}>
                  <label className="text-xs text-muted-foreground font-medium block mb-1">{field}</label>
                  <input
                    type={field.includes("PASSWORD") || field.includes("HASH") ? "password" : "text"}
                    value={dialogCreds[field] || ""}
                    onChange={e => setDialogCreds(prev => ({ ...prev, [field]: e.target.value }))}
                    className="h-9 w-full rounded-lg border border-input bg-background px-3 py-1 text-sm shadow-sm focus:outline-none focus:ring-1 focus:ring-ring"
                    placeholder={field}
                  />
                </div>
              ))}
            </div>

            {connResult && (
              <div className={`mt-3 flex items-start gap-2 rounded-md p-3 text-sm ${connResult.reachable ? "bg-emerald-50 dark:bg-emerald-950/20 text-emerald-700 dark:text-emerald-300" : "bg-rose-50 dark:bg-rose-950/20 text-rose-700 dark:text-rose-300"}`}>
                {connResult.reachable ? <CheckCircle2 className="h-4 w-4 mt-0.5 shrink-0" /> : <XCircle className="h-4 w-4 mt-0.5 shrink-0" />}
                <span>{connResult.reachable ? (locale === "fa" ? "اتصال موفق" : "Connection successful") : connResult.error || (locale === "fa" ? "خطا در اتصال" : "Connection failed")}</span>
              </div>
            )}

            <div className="flex items-center gap-2 mt-4">
              <button
                onClick={handleTestConnection}
                disabled={testingConn}
                className="inline-flex items-center gap-1.5 h-9 px-4 rounded-lg border border-input bg-background text-sm font-medium hover:bg-accent transition-colors"
              >
                {testingConn ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
                {locale === "fa" ? "تست اتصال" : "Test Connection"}
              </button>
              <button
                onClick={handleSaveCredentials}
                disabled={savingCreds}
                className="inline-flex items-center gap-1.5 h-9 px-4 rounded-lg bg-primary text-primary-foreground text-sm font-medium hover:bg-primary/90 transition-all shadow-sm"
              >
                {savingCreds ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                {locale === "fa" ? "ذخیره" : "Save"}
              </button>
              <button
                onClick={() => setDialogPlatform(null)}
                className="inline-flex items-center gap-1.5 h-9 px-4 rounded-lg text-sm font-medium text-muted-foreground hover:text-foreground"
              >
                {locale === "fa" ? "انصراف" : "Cancel"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Proxies */}
      <div>
        <h2 className="text-lg font-semibold mb-3 flex items-center gap-2">
          <Globe className="h-4 w-4" />
          {locale === "fa" ? "پروکسی" : "Proxy"} (HTTP / SOCKS5 / VLESS / Trojan)
        </h2>
        <Card className="shadow-sm">
          <CardContent className="px-4 py-4 space-y-3">
            {/* Quick Add by URL */}
            <div className="rounded-lg border border-dashed border-primary/30 bg-primary/5 p-3 space-y-3">
              <p className="text-xs font-medium text-muted-foreground flex items-center gap-1.5">
                <Link className="h-3 w-3" />
                {locale === "fa" ? "افزودن سریع با لینک" : "Quick Add by URL"}
              </p>
              <div className="flex gap-2">
                <input
                  value={proxyUrl}
                  onChange={e => setProxyUrl(e.target.value)}
                  onKeyDown={e => e.key === "Enter" && handleParseUrl()}
                  className="h-9 flex-1 rounded-lg border border-input bg-background px-3 py-1 text-sm font-mono"
                  placeholder="vless:// or trojan:// or http:// or socks5://..."
                />
                <button
                  onClick={handleParseUrl}
                  disabled={parsingUrl || !proxyUrl.trim()}
                  className="inline-flex items-center gap-1.5 h-9 px-4 rounded-lg bg-primary text-primary-foreground text-sm font-medium hover:bg-primary/90 transition-all shadow-sm disabled:opacity-50"
                >
                  {parsingUrl ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
                  {locale === "fa" ? "تشخیص" : "Parse"}
                </button>
              </div>

              {parsedProxy && (
                <div className="space-y-3">
                  <div className="rounded-lg border bg-background p-3 grid grid-cols-2 gap-x-4 gap-y-1.5 text-sm">
                    <div><span className="text-muted-foreground text-xs">{locale === "fa" ? "پروتکل" : "Protocol"}:</span> <span className="font-mono font-semibold">{parsedProxy.protocol.toUpperCase()}</span></div>
                    {parsedProxy.network && <div><span className="text-muted-foreground text-xs">{locale === "fa" ? "شبکه" : "Network"}:</span> <span className="font-mono">{parsedProxy.network}</span></div>}
                    <div className="col-span-2"><span className="text-muted-foreground text-xs">{locale === "fa" ? "آدرس" : "Host"}:</span> <span className="font-mono">{parsedProxy.address}:{parsedProxy.port}</span></div>
                    {parsedProxy.uuid && <div className="col-span-2 truncate"><span className="text-muted-foreground text-xs">UUID:</span> <span className="font-mono text-xs">{parsedProxy.uuid}</span></div>}
                    {parsedProxy.username && <div className="col-span-2"><span className="text-muted-foreground text-xs">{locale === "fa" ? "نام کاربری" : "Username"}:</span> <span className="font-mono text-xs">{parsedProxy.username}</span></div>}
                    {parsedProxy.password && <div className="col-span-2"><span className="text-muted-foreground text-xs">{locale === "fa" ? "رمز" : "Password"}:</span> <span className="font-mono text-xs">••••••••</span></div>}
                  </div>
                  <input
                    value={quickAddName}
                    onChange={e => setQuickAddName(e.target.value)}
                    className="h-9 w-full rounded-lg border border-input bg-background px-3 py-1 text-sm"
                    placeholder={locale === "fa" ? "نام پروکسی" : "Proxy name"}
                  />
                  <button
                    onClick={handleQuickAdd}
                    disabled={connStepStatus === "connecting"}
                    className="inline-flex items-center gap-1.5 h-9 px-4 rounded-lg bg-primary text-primary-foreground text-sm font-medium hover:bg-primary/90 transition-all shadow-sm disabled:opacity-50 w-full justify-center"
                  >
                    {connStepStatus === "connecting" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plug className="h-4 w-4" />}
                    {locale === "fa" ? "افزودن و اتصال" : "Add & Connect"}
                  </button>

                  {/* Step Progress */}
                  {connSteps.length > 0 && (
                    <div className="rounded-lg border bg-background p-3 space-y-2">
                      {connSteps.map((step, i) => (
                        <div key={i} className="flex items-center justify-between text-sm">
                          <div className="flex items-center gap-2">
                            {step.status === "success" ? (
                              <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                            ) : step.status === "failed" ? (
                              <XCircle className="h-4 w-4 text-rose-600" />
                            ) : (
                              <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
                            )}
                            <span>
                              {step.step === "dns_resolution"
                                ? (locale === "fa" ? "تشخیص DNS" : "DNS Resolution")
                                : step.step === "tcp_connect"
                                ? (locale === "fa" ? "اتصال TCP" : "TCP Connection")
                                : step.step}
                            </span>
                          </div>
                          <div className="flex items-center gap-2 text-xs text-muted-foreground">
                            {step.detail && <span className="font-mono">{step.detail}</span>}
                            {step.duration_ms !== undefined && step.duration_ms !== null && (
                              <span className="tabular-nums">{step.duration_ms}ms</span>
                            )}
                          </div>
                        </div>
                      ))}
                      {connStepStatus === "done" && (
                        <div className="flex items-center gap-2 text-sm text-emerald-600 pt-1 border-t">
                          <CheckCircle2 className="h-4 w-4" />
                          {locale === "fa" ? "✅ اتصال موفق" : "✅ Connection successful"}
                        </div>
                      )}
                      {connStepStatus === "failed" && (
                        <div className="flex items-center gap-2 text-sm text-rose-600 pt-1 border-t">
                          <XCircle className="h-4 w-4" />
                          {locale === "fa" ? "❌ اتصال ناموفق" : "❌ Connection failed"}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>

            <hr className="border-t border-border" />

            {loading ? (
              <Skeleton className="h-10 w-full" />
            ) : proxies.length === 0 ? (
              <p className="text-sm text-muted-foreground">{locale === "fa" ? "هیچ پروکسی‌ای اضافه نشده" : "No proxies configured"}</p>
            ) : (
              proxies.map(proxy => (
                <div key={proxy.id} className="flex items-center justify-between rounded-lg border p-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className={`h-2 w-2 rounded-full ${proxy.is_active ? "bg-emerald-500" : "bg-muted"}`} />
                    <div className="min-w-0">
                      <p className="text-sm font-medium">{proxy.name}</p>
                      <p className="text-xs text-muted-foreground truncate">{proxy.protocol}://{proxy.address}:{proxy.port}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {proxyTestResult[proxy.id] && (
                      <span className={`text-xs ${proxyTestResult[proxy.id].reachable ? "text-emerald-600" : "text-rose-600"}`}>
                        {proxyTestResult[proxy.id].reachable ? `OK ${proxyTestResult[proxy.id].latency_ms}ms` : "FAIL"}
                      </span>
                    )}
                    <button
                      onClick={() => testProxy(proxy.id)}
                      disabled={testingProxy === proxy.id}
                      className="inline-flex items-center justify-center h-8 w-8 rounded-md hover:bg-accent transition-colors"
                      title={locale === "fa" ? "تست" : "Test"}
                    >
                      {testingProxy === proxy.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
                    </button>
                    {!proxy.is_active && (
                      <button
                        onClick={() => activateProxy(proxy.id)}
                        className="inline-flex items-center justify-center h-8 w-8 rounded-md hover:bg-accent transition-colors"
                        title={locale === "fa" ? "فعال" : "Activate"}
                      >
                        <Plug className="h-4 w-4" />
                      </button>
                    )}
                    <button
                      onClick={() => deleteProxy(proxy.id)}
                      className="inline-flex items-center justify-center h-8 w-8 rounded-md hover:bg-destructive/10 hover:text-destructive transition-colors"
                      title={locale === "fa" ? "حذف" : "Delete"}
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              ))
            )}

            {showProxyForm && (
              <div className="rounded-lg border p-3 space-y-3">
                <input
                  value={editingProxy?.name || ""}
                  onChange={e => setEditingProxy(prev => ({ ...prev, name: e.target.value }))}
                  className="h-9 w-full rounded-lg border border-input bg-background px-3 py-1 text-sm"
                  placeholder={locale === "fa" ? "نام پروکسی" : "Proxy name"}
                />
                <div className="grid grid-cols-2 gap-2">
                  <select
                    value={editingProxy?.protocol || "http"}
                    onChange={e => setEditingProxy(prev => ({ ...prev, protocol: e.target.value }))}
                    className="h-9 rounded-lg border border-input bg-background px-3 py-1 text-sm"
                  >
                    <option value="http">HTTP</option>
                    <option value="https">HTTPS</option>
                    <option value="socks5">SOCKS5</option>
                    <option value="vless">VLESS</option>
                    <option value="trojan">Trojan</option>
                  </select>
                  {editingProxy?.protocol && !["http", "https", "socks5", "socks5h"].includes(editingProxy.protocol) && (
                    <input
                      value={editingProxy?.network || ""}
                      onChange={e => setEditingProxy(prev => ({ ...prev, network: e.target.value }))}
                      className="h-9 rounded-lg border border-input bg-background px-3 py-1 text-sm"
                      placeholder={locale === "fa" ? "شبکه (ws/tcp/grpc)" : "Network (ws/tcp/grpc)"}
                    />
                  )}
                </div>
                <div className="grid grid-cols-3 gap-2">
                  <input
                    value={editingProxy?.address || ""}
                    onChange={e => handleAddressChange(e.target.value)}
                    className="h-9 rounded-lg border border-input bg-background px-3 py-1 text-sm col-span-2"
                    placeholder="vless:// or trojan:// or http:// or socks5://..."
                  />
                  <input
                    type="number"
                    value={editingProxy?.port || ""}
                    onChange={e => setEditingProxy(prev => ({ ...prev, port: parseInt(e.target.value) || 0 }))}
                    className="h-9 rounded-lg border border-input bg-background px-3 py-1 text-sm"
                    placeholder={locale === "fa" ? "پورت" : "Port"}
                  />
                </div>
                {(editingProxy?.protocol === "http" || editingProxy?.protocol === "https" || editingProxy?.protocol === "socks5") && (
                  <>
                    <input
                      value={editingProxy?.username || ""}
                      onChange={e => setEditingProxy(prev => ({ ...prev, username: e.target.value }))}
                      className="h-9 w-full rounded-lg border border-input bg-background px-3 py-1 text-sm"
                      placeholder={locale === "fa" ? "نام کاربری" : "Username"}
                    />
                    <input
                      value={editingProxy?.password || ""}
                      onChange={e => setEditingProxy(prev => ({ ...prev, password: e.target.value }))}
                      className="h-9 w-full rounded-lg border border-input bg-background px-3 py-1 text-sm"
                      placeholder={locale === "fa" ? "رمز عبور" : "Password"}
                    />
                  </>
                )}
                {editingProxy?.protocol === "vless" && (
                  <input
                    value={editingProxy?.uuid || ""}
                    onChange={e => setEditingProxy(prev => ({ ...prev, uuid: e.target.value }))}
                    className="h-9 w-full rounded-lg border border-input bg-background px-3 py-1 text-sm"
                    placeholder="UUID"
                  />
                )}
                {editingProxy?.protocol === "trojan" && (
                  <input
                    value={editingProxy?.password || ""}
                    onChange={e => setEditingProxy(prev => ({ ...prev, password: e.target.value }))}
                    className="h-9 w-full rounded-lg border border-input bg-background px-3 py-1 text-sm"
                    placeholder={locale === "fa" ? "رمز عبور" : "Password"}
                  />
                )}
                <div className="flex gap-2">
                  <button onClick={saveProxy} className="inline-flex items-center gap-1.5 h-9 px-4 rounded-lg bg-primary text-primary-foreground text-sm font-medium hover:bg-primary/90 transition-all shadow-sm">
                    <Save className="h-4 w-4" />
                    {locale === "fa" ? "ذخیره" : "Save"}
                  </button>
                  <button onClick={() => { setShowProxyForm(false); setEditingProxy(null); }} className="inline-flex items-center gap-1.5 h-9 px-4 rounded-lg text-sm font-medium text-muted-foreground hover:text-foreground">
                    {locale === "fa" ? "انصراف" : "Cancel"}
                  </button>
                </div>
              </div>
            )}

            {!showProxyForm && (
              <button
                onClick={() => { setShowProxyForm(true); setEditingProxy({ protocol: "http" }); }}
                className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground transition-colors"
              >
                <Plus className="h-4 w-4" />
                {locale === "fa" ? "افزودن پروکسی" : "Add Proxy"}
              </button>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
