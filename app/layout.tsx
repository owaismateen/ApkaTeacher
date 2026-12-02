import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import "./globals.css";
import { AccessibilityProvider } from "@/components/AccessibilityProvider";
import { AccessibilityBar } from "@/components/AccessibilityBar";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Aapka Teacher — Urdu Voice & Vision AI Study Tutor",
  description:
    "Accessible Urdu Voice and Vision AI Study Tutor for School, College, University (BS/MS), Entry Tests (MDCAT, ECAT, NET, CSS, IELTS), and Self-Learners.",
  applicationName: "Aapka Teacher",
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "Aapka Teacher",
  },
  icons: {
    icon: "/icons/icon.svg",
    apple: "/icons/icon.svg",
  },
};

export const viewport: Viewport = {
  themeColor: "#09090B",
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      data-a11y-mode="standard"
      className={inter.variable}
      suppressHydrationWarning
    >
      <body className="antialiased" suppressHydrationWarning>
        <AccessibilityProvider>
          <AccessibilityBar />
          <main className="mx-auto w-full max-w-5xl px-3 pb-24 pt-4 sm:px-6 sm:pt-6">
            {children}
          </main>
        </AccessibilityProvider>
      </body>
    </html>
  );
}
