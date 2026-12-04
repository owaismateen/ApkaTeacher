import type { Metadata, Viewport } from "next";
import { Inter, Poppins } from "next/font/google";
import "./globals.css";
import { AccessibilityProvider } from "@/components/AccessibilityProvider";
import { InstallAppPopup } from "@/components/ui/InstallAppPopup";

const inter = Inter({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-inter",
  display: "swap",
});

const poppins = Poppins({
  subsets: ["latin"],
  weight: ["500", "600", "700"],
  variable: "--font-poppins",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Aapka Teacher — Urdu Voice & Vision AI Study Tutor",
  description:
    "Accessible Urdu Voice and Vision AI Study Tutor with natural Urdu voice, visual study explanations, and spoken viva practice.",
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
  themeColor: "#101010",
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
      className={`${inter.variable} ${poppins.variable}`}
      suppressHydrationWarning
    >
      <body className="antialiased" suppressHydrationWarning>
        <AccessibilityProvider>
          {children}
          <InstallAppPopup />
        </AccessibilityProvider>
      </body>
    </html>
  );
}
