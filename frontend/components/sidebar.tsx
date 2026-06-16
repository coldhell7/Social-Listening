"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { MessageSquare, BarChart3, Activity, LayoutDashboard, HeartPulse, Settings, Languages } from "lucide-react";
import { cn } from "@/lib/utils";
import { useI18n } from "@/lib/i18n/context";

export function Sidebar() {
  const pathname = usePathname();
  const { t, locale, toggleLocale } = useI18n();

  const navItems = [
    { href: "/dashboard", label: t.nav.dashboard, icon: LayoutDashboard },
    { href: "/", label: t.nav.timeline, icon: MessageSquare },
    { href: "/analytics", label: t.nav.analytics, icon: BarChart3 },
    { href: "/sources", label: t.nav.projects, icon: Activity },
    { href: "/health", label: t.nav.health, icon: HeartPulse },
    { href: "/settings", label: t.nav.settings, icon: Settings },
  ];

  return (
    <nav className="flex-1 p-2 space-y-1">
      {navItems.map((item) => {
        const isActive =
          item.href === "/"
            ? pathname === "/"
            : pathname.startsWith(item.href);
        return (
          <Link
            key={item.href}
            href={item.href}
            className={cn(
              "flex items-center gap-3 px-3 py-2 rounded-md text-sm font-medium transition-colors",
              isActive
                ? "bg-accent text-foreground"
                : "text-muted-foreground hover:text-foreground hover:bg-accent"
            )}
          >
            <item.icon className="h-4 w-4" />
            {item.label}
          </Link>
        );
      })}

      <div className="pt-3 mt-3 border-t border-border/50">
        <button
          onClick={toggleLocale}
          className="flex items-center gap-3 px-3 py-2 rounded-md text-sm font-medium w-full text-muted-foreground hover:text-foreground hover:bg-accent transition-colors"
        >
          <Languages className="h-4 w-4" />
          {locale === "fa" ? "English" : "فارسی"}
        </button>
      </div>
    </nav>
  );
}
