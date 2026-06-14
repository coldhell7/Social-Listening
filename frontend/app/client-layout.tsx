"use client";

import { I18nProvider, useI18n } from "@/lib/i18n/context";
import { useEffect } from "react";
import { NavigationProgress } from "@/components/navigation-progress";

function DirSetter({ children }: { children: React.ReactNode }) {
  const { dir, locale } = useI18n();
  useEffect(() => {
    document.documentElement.dir = dir;
    document.documentElement.lang = locale;
  }, [dir, locale]);
  return <>{children}</>;
}

export function ClientLayout({ children }: { children: React.ReactNode }) {
  return (
    <I18nProvider>
      <NavigationProgress />
      <DirSetter>{children}</DirSetter>
    </I18nProvider>
  );
}
