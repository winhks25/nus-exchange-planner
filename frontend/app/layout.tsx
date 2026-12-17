import type { Metadata } from "next";
import QueryProvider from "@/components/QueryProvider";
import AppShell from "@/components/layout/AppShell";
import { MappingsSelectionProvider } from "@/components/mappings/MappingsSelectionProvider";
import "./globals.css";

export const metadata: Metadata = {
  title: "NUS Exchange Planner",
  description: "Explore exchange module mappings",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>
        <QueryProvider>
          <MappingsSelectionProvider>
            <AppShell>{children}</AppShell>
          </MappingsSelectionProvider>
        </QueryProvider>
      </body>
    </html>
  );
}
