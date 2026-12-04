"use client";

import { AuthGate } from "@/components/auth/AuthGate";
import { AccessibilityBar } from "@/components/AccessibilityBar";

export default function WorkspaceLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <AuthGate>
      <div
        className="workspace-shell min-h-screen overflow-x-hidden"
        style={{
          backgroundColor: "var(--app-bg)",
          color: "var(--app-text)",
        }}
      >
        <AccessibilityBar />
        <main className="mx-auto w-full max-w-5xl px-3 pb-24 pt-4 sm:px-6 sm:pt-6">
          {children}
        </main>
      </div>
    </AuthGate>
  );
}
