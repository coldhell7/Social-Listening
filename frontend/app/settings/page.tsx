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
  RefreshCw,
  Eye,
  EyeOff,
  Plug,
  Loader2,
  Plus,
  Trash2,
  Globe,
  Shield,
} from "lucide-react";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { useI18n } from "@/lib/i18n/context";
import {
  fetchSettings,
  updateSetting,
  fetchCredentials,
  saveCredential,
  testCredential,
  fetchProxies,
  createProxy,
  deleteProxy as deleteProxyApi,
  activateProxy as activateProxyApi,
  testProxy as testProxyApi,
  testProxyDetail,
  parseProxyUrl,
} from "@/lib/api";

const PLATFORMS = [
  { key: "telegram", label: "Telegram", icon: Send, color: "text-blue-500", fields: ["TELEGRAM_API_ID", "TELEGRAM_API_HASH", "TELEGRAM_BOT_TOKEN", "TELEGRAM_PHONE"] },
  { key: "twitter", label: "Twitter / X", icon: AtSign, color: "text-sky-500", fields: ["TWITTER_USERNAME", "TWITTER_PASSWORD", "TWITTER_EMAIL"] },
  { key: "instagram", label: "Instagram", icon: Camera, color: "text-pink-500", fields: ["INSTAGRAM_USERNAME", "INSTAGRAM_PASSWORD"] },
  { key: "linkedin", label: "LinkedIn", icon: Briefcase, color: "text-blue-700", fields: ["LINKEDIN_EMAIL", "LINKEDIN_PASSWORD", "LINKEDIN_COOKIES"] },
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
  const [testingProxy, setTestingProxy] = useState<string | null>(null);
  const [proxyTestResult, setProxyTestResult] = useState<Record<string, { reachable: boolean; latency_ms?: number; error?: string }>>({});
  const [dialogPlatform, setDialogPlatform] = useState<string | null>(null);
  const [dialogCreds, setDialogCreds] = useState<Record<string, string>>({});
  const [testingConn, setTestingConn] = useState(false);
  const [connResult, setConnResult] = useState<{ reachable?: boolean; error?: string } | null>(null);
  const [savingCreds, setSavingCreds] = useState(false);

  const [wizardOpen, setWizardOpen] = useState(false);
  const [wizardStep, setWizardStep] = useState(1);
  const [wizardData, setWizardData] = useState<Partial<ProxyItem>>({ protocol: "http" });
  const [wizardUrl, setWizardUrl] = useState("");
  const [wizardParsing, setWizardParsing] = useState(false);
  const [wizardTestStatus, setWizardTestStatus] = useState<"idle" | "testing" | "success" | "failed">("idle");
  const [wizardTestSteps, setWizardTestSteps] = useState<any[]>([]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [settings, credsRes, proxiesRes] = await Promise.all([
        fetchSettings(),
        fetchCredentials(),
        fetchProxies(),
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
      const data = await testCredential(dialogPlatform, fields);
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
      await saveCredential(dialogPlatform, fields);
      setDialogPlatform(null);
      load();
    } catch {}
    setSavingCreds(false);
  };

  const testProxy = async (id: string) => {
    setTestingProxy(id);
    try {
      const data = await testProxyApi(id);
      setProxyTestResult(prev => ({ ...prev, [id]: data }));
    } catch {}
    setTestingProxy(null);
  };

  const handleWizardSave = async () => {
    if (!wizardData?.name || !wizardData?.address || !wizardData?.port) return;
    try {
      await createProxy(wizardData);
      setWizardOpen(false);
      setWizardStep(1);
      setWizardData({ protocol: "http" });
      setWizardUrl("");
      setWizardTestStatus("idle");
      setWizardTestSteps([]);
      load();
    } catch {}
  };

  const deleteProxy = async (id: string) => {
    try {
      await deleteProxyApi(id);
      load();
    } catch {}
  };

  const activateProxy = async (id: string) => {
    try {
      await activateProxyApi(id);
      load();
    } catch {}
  };

  const handleWizardParse = async () => {
    if (!wizardUrl.trim()) return;
    setWizardParsing(true);
    try {
      const data = await parseProxyUrl(wizardUrl.trim());
      setWizardData(prev => ({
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
        name: data.name || data.protocol.toUpperCase() + " @ " + data.address,
      }));
      setWizardStep(2);
    } catch {}
    setWizardParsing(false);
  };

  const handleWizardUrlKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter") handleWizardParse();
  };

  const handleWizardField = (field: string, value: any) => {
    setWizardData(prev => ({ ...prev, [field]: value }));
  };

  const handleWizardAddressChange = async (value: string) => {
    if (value.includes("://")) {
      try {
        const data = await parseProxyUrl(value.trim());
        setWizardData(prev => ({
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
      } catch {}
    }
    setWizardData(prev => ({ ...prev, address: value }));
  };

  const handleWizardTest = async () => {
    setWizardTestStatus("testing");
    setWizardTestSteps([]);
    try {
      const created = await createProxy(wizardData);
      const testData = await testProxyDetail(created.id);

      if (testData.steps && testData.steps.length > 0) {
        testData.steps.forEach((step: any, i: number) => {
          setTimeout(() => {
            setWizardTestSteps(prev => [...prev, step]);
          }, 400 * (i + 1));
        });
        setTimeout(() => {
          setWizardTestStatus(testData.reachable ? "success" : "failed");
        }, 400 * testData.steps.length + 600);
      } else {
        setWizardTestStatus(testData.reachable ? "success" : "failed");
      }

      if (testData.reachable) {
        setTimeout(() => { setWizardStep(4); }, 400 * (testData.steps?.length || 1) + 1200);
      }
    } catch {
      setWizardTestStatus("failed");
    }
  };

  const openWizard = () => {
    setWizardOpen(true);
    setWizardStep(1);
    setWizardData({ protocol: "http" });
    setWizardUrl("");
    setWizardTestStatus("idle");
    setWizardTestSteps([]);
  };

  const closeWizard = () => {
    setWizardOpen(false);
    setWizardStep(1);
    setWizardData({ protocol: "http" });
    setWizardUrl("");
    setWizardTestStatus("idle");
    setWizardTestSteps([]);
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
              {PLATFORMS.find(p => p.key === dialogPlatform)?.fields.map(field => {
                const isMultiline = field === "LINKEDIN_COOKIES";
                const isSecret = field.includes("PASSWORD") || field.includes("HASH") || field === "TELEGRAM_BOT_TOKEN";
                const hint = field === "TELEGRAM_BOT_TOKEN"
                  ? (locale === "fa" ? "از @BotFather توکن بگیر" : "Get token from @BotFather")
                  : field === "TELEGRAM_PHONE"
                  ? (locale === "fa" ? "برای اتصال با شماره تلفن — اختیاری" : "For user account via phone — optional")
                  : field === "LINKEDIN_COOKIES"
                  ? (locale === "fa" ? "JSON کوکی از مرورگر — جایگزین ورود" : "Paste cookies JSON from browser — replaces login")
                  : "";
                return (
                  <div key={field}>
                    <label className="text-xs text-muted-foreground font-medium block mb-1">
                      {field}
                      {hint && <span className="text-[10px] text-muted-foreground/60 ml-1">({hint})</span>}
                    </label>
                    {isMultiline ? (
                      <textarea
                        value={dialogCreds[field] || ""}
                        onChange={e => setDialogCreds(prev => ({ ...prev, [field]: e.target.value }))}
                        className="h-24 w-full rounded-lg border border-input bg-background px-3 py-2 text-sm shadow-sm focus:outline-none focus:ring-1 focus:ring-ring resize-none font-mono"
                        placeholder={"[{\"name\":\"li_at\",\"value\":\"...\"}]"}
                        rows={3}
                      />
                    ) : (
                      <input
                        type={isSecret ? "password" : "text"}
                        value={dialogCreds[field] || ""}
                        onChange={e => setDialogCreds(prev => ({ ...prev, [field]: e.target.value }))}
                        className="h-9 w-full rounded-lg border border-input bg-background px-3 py-1 text-sm shadow-sm focus:outline-none focus:ring-1 focus:ring-ring"
                        placeholder={field}
                      />
                    )}
                  </div>
                );
              })}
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

            <button
              onClick={openWizard}
              className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground transition-colors"
            >
              <Plus className="h-4 w-4" />
              {locale === "fa" ? "افزودن پروکسی" : "Add Proxy"}
            </button>
          </CardContent>
        </Card>
      </div>

      {/* Proxy Wizard Dialog */}
      {wizardOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50" onClick={closeWizard}>
          <div className="bg-background rounded-xl shadow-2xl border w-full max-w-lg mx-4 max-h-[90vh] overflow-y-auto"
            onClick={e => e.stopPropagation()}
          >
            {/* Header with steps */}
            <div className="p-5 pb-0">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-lg font-semibold">
                  {wizardStep === 1 && (locale === "fa" ? "افزودن پروکسی" : "Add Proxy")}
                  {wizardStep === 2 && (locale === "fa" ? "تنظیمات پروکسی" : "Proxy Configuration")}
                  {wizardStep === 3 && (locale === "fa" ? "تست اتصال" : "Connection Test")}
                  {wizardStep === 4 && (locale === "fa" ? "ذخیره پروکسی" : "Save Proxy")}
                </h3>
                <button onClick={closeWizard} className="text-muted-foreground hover:text-foreground text-xl leading-none">&times;</button>
              </div>
              {/* Step indicators */}
              <div className="flex items-center gap-1 mb-5">
                {[1, 2, 3, 4].map(step => (
                  <div key={step} className="flex items-center gap-1 flex-1">
                    <div className={`h-2 rounded-full transition-all flex-1 ${step <= wizardStep ? "bg-primary" : "bg-muted"}`} />
                  </div>
                ))}
              </div>
            </div>

            <div className="px-5 pb-5 space-y-4">
              {/* Step 1: Import */}
              {wizardStep === 1 && (
                <div className="space-y-4">
                  <div>
                    <label className="text-xs font-medium text-muted-foreground block mb-1.5">
                      {locale === "fa" ? "لینک پروکسی را وارد کنید" : "Paste proxy URL"}
                    </label>
                    <div className="flex gap-2">
                      <input
                        value={wizardUrl}
                        onChange={e => setWizardUrl(e.target.value)}
                        onKeyDown={handleWizardUrlKeyDown}
                        className="h-10 flex-1 rounded-lg border border-input bg-background px-3 text-sm font-mono"
                        placeholder="vless:// or trojan:// or http:// or socks5://..."
                      />
                      <button
                        onClick={handleWizardParse}
                        disabled={wizardParsing || !wizardUrl.trim()}
                        className="inline-flex items-center gap-1.5 h-10 px-4 rounded-lg bg-primary text-primary-foreground text-sm font-medium hover:bg-primary/90 disabled:opacity-50"
                      >
                        {wizardParsing ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
                        {locale === "fa" ? "تشخیص" : "Parse"}
                      </button>
                    </div>
                    <p className="text-xs text-muted-foreground mt-1.5">
                      {locale === "fa" ? "پشتیبانی: VLESS، Trojan، HTTP، HTTPS، SOCKS5" : "Supports: VLESS, Trojan, HTTP, HTTPS, SOCKS5"}
                    </p>
                  </div>

                  <div className="relative">
                    <div className="absolute inset-0 flex items-center">
                      <span className="w-full border-t" />
                    </div>
                    <div className="relative flex justify-center text-xs uppercase">
                      <span className="bg-background px-2 text-muted-foreground">{locale === "fa" ? "یا" : "or"}</span>
                    </div>
                  </div>

                  <button
                    onClick={() => setWizardStep(2)}
                    className="w-full h-10 rounded-lg border border-input bg-background text-sm font-medium hover:bg-accent transition-colors"
                  >
                    {locale === "fa" ? "ورود دستی اطلاعات" : "Enter manually"}
                  </button>
                </div>
              )}

              {/* Step 2: Configure */}
              {wizardStep === 2 && (
                <div className="space-y-3">
                  <input
                    value={wizardData?.name || ""}
                    onChange={e => handleWizardField("name", e.target.value)}
                    className="h-9 w-full rounded-lg border border-input bg-background px-3 text-sm"
                    placeholder={locale === "fa" ? "نام پروکسی" : "Proxy name"}
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <select
                      value={wizardData?.protocol || "http"}
                      onChange={e => handleWizardField("protocol", e.target.value)}
                      className="h-9 rounded-lg border border-input bg-background px-3 text-sm"
                    >
                      <option value="http">HTTP</option>
                      <option value="https">HTTPS</option>
                      <option value="socks5">SOCKS5</option>
                      <option value="vless">VLESS</option>
                      <option value="trojan">Trojan</option>
                    </select>
                    {wizardData?.protocol && !["http", "https", "socks5", "socks5h"].includes(wizardData.protocol) && (
                      <input
                        value={wizardData?.network || ""}
                        onChange={e => handleWizardField("network", e.target.value)}
                        className="h-9 rounded-lg border border-input bg-background px-3 text-sm"
                        placeholder={locale === "fa" ? "شبکه (ws/tcp/grpc)" : "Network (ws/tcp/grpc)"}
                      />
                    )}
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    <input
                      value={wizardData?.address || ""}
                      onChange={e => handleWizardAddressChange(e.target.value)}
                      className="h-9 rounded-lg border border-input bg-background px-3 text-sm col-span-2"
                      placeholder="vless:// or trojan:// or http://..."
                    />
                    <input
                      type="number"
                      value={wizardData?.port || ""}
                      onChange={e => handleWizardField("port", parseInt(e.target.value) || 0)}
                      className="h-9 rounded-lg border border-input bg-background px-3 text-sm"
                      placeholder={locale === "fa" ? "پورت" : "Port"}
                    />
                  </div>
                  {(wizardData?.protocol === "http" || wizardData?.protocol === "https" || wizardData?.protocol === "socks5") && (
                    <>
                      <input
                        value={wizardData?.username || ""}
                        onChange={e => handleWizardField("username", e.target.value)}
                        className="h-9 w-full rounded-lg border border-input bg-background px-3 text-sm"
                        placeholder={locale === "fa" ? "نام کاربری" : "Username"}
                      />
                      <input
                        value={wizardData?.password || ""}
                        onChange={e => handleWizardField("password", e.target.value)}
                        className="h-9 w-full rounded-lg border border-input bg-background px-3 text-sm"
                        placeholder={locale === "fa" ? "رمز عبور" : "Password"}
                      />
                    </>
                  )}
                  {wizardData?.protocol === "vless" && (
                    <input
                      value={wizardData?.uuid || ""}
                      onChange={e => handleWizardField("uuid", e.target.value)}
                      className="h-9 w-full rounded-lg border border-input bg-background px-3 text-sm"
                      placeholder="UUID"
                    />
                  )}
                  {wizardData?.protocol === "trojan" && (
                    <input
                      value={wizardData?.password || ""}
                      onChange={e => handleWizardField("password", e.target.value)}
                      className="h-9 w-full rounded-lg border border-input bg-background px-3 text-sm"
                      placeholder={locale === "fa" ? "رمز عبور" : "Password"}
                    />
                  )}
                </div>
              )}

              {/* Step 3: Test */}
              {wizardStep === 3 && (
                <div className="space-y-4">
                  <div className="rounded-lg border bg-background p-4 space-y-2">
                    <div className="flex items-center justify-between text-sm">
                      <span className="font-medium">{locale === "fa" ? "اتصال به" : "Connecting to"}</span>
                      <span className="font-mono text-xs text-muted-foreground">{wizardData.protocol}://{wizardData.address}:{wizardData.port}</span>
                    </div>
                    {wizardTestSteps.length > 0 && (
                      <div className="space-y-2 pt-2 border-t">
                        {wizardTestSteps.map((step, i) => (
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
                      </div>
                    )}
                    {wizardTestStatus === "success" && (
                      <div className="flex items-center gap-2 text-sm text-emerald-600 pt-2 border-t">
                        <CheckCircle2 className="h-4 w-4" />
                        {locale === "fa" ? "اتصال موفق" : "Connection successful"}
                      </div>
                    )}
                    {wizardTestStatus === "failed" && (
                      <div className="flex items-center gap-2 text-sm text-rose-600 pt-2 border-t">
                        <XCircle className="h-4 w-4" />
                        {locale === "fa" ? "اتصال ناموفق" : "Connection failed"}
                      </div>
                    )}
                  </div>

                  {wizardTestStatus === "idle" && (
                    <button
                      onClick={handleWizardTest}
                      className="w-full h-10 rounded-lg bg-primary text-primary-foreground text-sm font-medium hover:bg-primary/90"
                    >
                      <Plug className="h-4 w-4 inline mr-1.5" />
                      {locale === "fa" ? "شروع تست" : "Start Test"}
                    </button>
                  )}
                  {wizardTestStatus === "testing" && (
                    <div className="flex items-center justify-center gap-2 text-sm text-muted-foreground">
                      <Loader2 className="h-4 w-4 animate-spin" />
                      {locale === "fa" ? "در حال تست..." : "Testing..."}
                    </div>
                  )}
                </div>
              )}

              {/* Step 4: Save */}
              {wizardStep === 4 && (
                <div className="space-y-4">
                  <div className="rounded-lg border bg-background p-4 space-y-2">
                    <div className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-sm">
                      <div>
                        <span className="text-muted-foreground text-xs">{locale === "fa" ? "پروتکل" : "Protocol"}:</span>
                        <span className="font-mono font-semibold block">{wizardData.protocol?.toUpperCase()}</span>
                      </div>
                      {wizardData.network && <div>
                        <span className="text-muted-foreground text-xs">{locale === "fa" ? "شبکه" : "Network"}:</span>
                        <span className="font-mono block">{wizardData.network}</span>
                      </div>}
                      <div className="col-span-2">
                        <span className="text-muted-foreground text-xs">{locale === "fa" ? "آدرس" : "Host"}:</span>
                        <span className="font-mono block">{wizardData.address}:{wizardData.port}</span>
                      </div>
                      {wizardData.uuid && <div className="col-span-2 truncate">
                        <span className="text-muted-foreground text-xs">UUID:</span>
                        <span className="font-mono text-xs block truncate">{wizardData.uuid}</span>
                      </div>}
                      {wizardData.username && <div className="col-span-2">
                        <span className="text-muted-foreground text-xs">{locale === "fa" ? "نام کاربری" : "Username"}:</span>
                        <span className="font-mono text-xs block">{wizardData.username}</span>
                      </div>}
                    </div>
                  </div>

                  <input
                    value={wizardData?.name || ""}
                    onChange={e => handleWizardField("name", e.target.value)}
                    className="h-9 w-full rounded-lg border border-input bg-background px-3 text-sm"
                    placeholder={locale === "fa" ? "نام پروکسی" : "Proxy name"}
                  />

                  <button
                    onClick={handleWizardSave}
                    disabled={!wizardData?.name || !wizardData?.address || !wizardData?.port}
                    className="w-full h-10 rounded-lg bg-primary text-primary-foreground text-sm font-medium hover:bg-primary/90 disabled:opacity-50"
                  >
                    <Save className="h-4 w-4 inline mr-1.5" />
                    {locale === "fa" ? "ذخیره پروکسی" : "Save Proxy"}
                  </button>
                </div>
              )}

              {/* Navigation */}
              <div className="flex items-center justify-between pt-2">
                <div>
                  {wizardStep > 1 && wizardStep <= 3 && (
                    <button
                      onClick={() => {
                        if (wizardStep === 2 && wizardUrl) { setWizardStep(1); }
                        else if (wizardStep === 2) { setWizardStep(1); }
                        else if (wizardStep === 3) { setWizardStep(2); setWizardTestStatus("idle"); setWizardTestSteps([]); }
                        else if (wizardStep === 4) { setWizardStep(3); }
                      }}
                      className="inline-flex items-center gap-1.5 h-9 px-4 rounded-lg text-sm font-medium text-muted-foreground hover:text-foreground"
                    >
                      {locale === "fa" ? "→ قبلی" : "← Back"}
                    </button>
                  )}
                </div>
                <div>
                  {wizardStep === 2 && (
                    <button
                      onClick={() => setWizardStep(3)}
                      disabled={!wizardData?.address || !wizardData?.port}
                      className="inline-flex items-center gap-1.5 h-9 px-4 rounded-lg bg-primary text-primary-foreground text-sm font-medium hover:bg-primary/90 disabled:opacity-50"
                    >
                      {locale === "fa" ? "تست اتصال" : "Test Connection"} →
                    </button>
                  )}
                  {wizardStep === 3 && wizardTestStatus === "failed" && (
                    <button
                      onClick={() => setWizardStep(2)}
                      className="inline-flex items-center gap-1.5 h-9 px-4 rounded-lg text-sm font-medium text-muted-foreground hover:text-foreground"
                    >
                      {locale === "fa" ? "تصحیح تنظیمات" : "Fix Settings"}
                    </button>
                  )}
                  {wizardStep === 3 && (wizardTestStatus === "success" || wizardTestStatus === "failed") && (
                    <button
                      onClick={() => setWizardStep(4)}
                      className="inline-flex items-center gap-1.5 h-9 px-4 rounded-lg bg-primary text-primary-foreground text-sm font-medium hover:bg-primary/90"
                    >
                      {locale === "fa" ? "ادامه" : "Continue"} →
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
