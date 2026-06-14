import type { Metadata } from "next";
import "@fontsource/vazirmatn/400.css";
import "@fontsource/vazirmatn/500.css";
import "@fontsource/vazirmatn/600.css";
import "@fontsource/vazirmatn/700.css";
import "@fontsource/vazirmatn/800.css";
import { MessageSquare } from "lucide-react";
import "./globals.css";
import { Sidebar } from "@/components/sidebar";
import { ClientLayout } from "./client-layout";

export const metadata: Metadata = {
  title: "Social Listening Dashboard",
  description: "Monitor and analyze social media conversations",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="fa">
      <body style={{ fontFamily: "'Vazirmatn', system-ui, sans-serif" }}>
        <ClientLayout>
          <div className="flex min-h-screen bg-[radial-gradient(ellipse_at_top,_var(--tw-gradient-stops))] from-background via-background to-muted/30">
            <aside className="fixed inset-y-0 left-0 z-30 w-56 border-r bg-card/80 backdrop-blur-xl flex flex-col md:sticky">
              <div className="flex items-center gap-2 px-4 h-14 border-b border-border/50">
                <div className="h-7 w-7 rounded-xl bg-gradient-to-br from-primary to-primary/60 flex items-center justify-center shadow-sm">
                  <MessageSquare className="h-4 w-4 text-primary-foreground" />
                </div>
                <span className="font-semibold text-sm tracking-tight">Social Listening</span>
              </div>
              <Sidebar />
              <div className="p-4 border-t border-border/50">
                <p className="text-xs text-muted-foreground/60">
                  Social Listening v0.1
                </p>
              </div>
            </aside>

            <main className="flex-1 p-4 md:p-6 lg:p-8 min-w-0">
              {children}
            </main>
          </div>
        </ClientLayout>
      </body>
    </html>
  );
}
