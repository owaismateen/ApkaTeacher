"use client";

import { useEffect, useState } from "react";
import { Download, Smartphone, X } from "lucide-react";

interface BeforeInstallPromptEvent extends Event {
  readonly platforms: string[];
  readonly userChoice: Promise<{
    outcome: "accepted" | "dismissed";
    platform: string;
  }>;
  prompt(): Promise<void>;
}

const INSTALLED_STORAGE_KEY = "aapka_app_installed";

export function InstallAppPopup() {
  const [visible, setVisible] = useState(false);
  const [deferredPrompt, setDeferredPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [showGuide, setShowGuide] = useState(false);
  const [isMobileDevice, setIsMobileDevice] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined") return;

    const isStandalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      Boolean((window.navigator as Navigator & { standalone?: boolean }).standalone);
    const alreadyInstalled =
      localStorage.getItem(INSTALLED_STORAGE_KEY) === "1";

    if (isStandalone || alreadyInstalled) {
      return;
    }

    const ua = window.navigator.userAgent.toLowerCase();
    setIsMobileDevice(/android|iphone|ipad|ipod|mobile/.test(ua));

    const handleBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    const handleAppInstalled = () => {
      localStorage.setItem(INSTALLED_STORAGE_KEY, "1");
      setVisible(false);
      setDeferredPrompt(null);
    };

    window.addEventListener("beforeinstallprompt", handleBeforeInstall);
    window.addEventListener("appinstalled", handleAppInstalled);

    const timer = window.setTimeout(() => {
      const standaloneNow =
        window.matchMedia("(display-mode: standalone)").matches ||
        Boolean((window.navigator as Navigator & { standalone?: boolean }).standalone);
      if (standaloneNow || localStorage.getItem(INSTALLED_STORAGE_KEY) === "1") {
        return;
      }
      setVisible(true);
    }, 1500);

    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("beforeinstallprompt", handleBeforeInstall);
      window.removeEventListener("appinstalled", handleAppInstalled);
    };
  }, []);

  const handleDismiss = () => {
    setVisible(false);
  };

  const handleInstallClick = async () => {
    if (deferredPrompt) {
      try {
        await deferredPrompt.prompt();
        const choice = await deferredPrompt.userChoice;
        if (choice.outcome === "accepted") {
          setVisible(false);
        }
        setDeferredPrompt(null);
      } catch {
        setShowGuide(true);
      }
      return;
    }
    setShowGuide((prev) => !prev);
  };

  if (!visible) return null;

  return (
    <aside
      aria-label="Install Aapka Teacher App"
      className="no-print fixed bottom-4 left-4 right-4 z-[9999] rounded-[25px] border-2 border-[#FFAE00] bg-[#161616] p-5 text-white sm:bottom-6 sm:left-auto sm:right-6 sm:w-[380px]"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[14px] border-2 border-[#363636] bg-[#1A1A1A] text-[#FFAE00]">
            <Smartphone className="h-5 w-5" strokeWidth={2} />
          </div>
          <div>
            <h3 className="font-['Poppins'] text-sm font-bold text-white sm:text-base">
              Install Aapka Teacher
            </h3>
            <p className="mt-1 text-xs leading-relaxed text-[#A0A0A0]">
              Add a shortcut to your home screen or desktop for instant 1-tap access.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={handleDismiss}
          aria-label="Close install prompt"
          className="rounded-[12px] p-1 text-[#A0A0A0] transition-colors hover:text-white"
        >
          <X className="h-4 w-4" strokeWidth={2} />
        </button>
      </div>

      {showGuide && (
        <div className="mt-3 space-y-1 rounded-[16px] border-2 border-[#363636] bg-[#101010] px-3.5 py-3 text-xs font-medium text-[#FFAE00]">
          {isMobileDevice ? (
            <>
              <p>1. Tap the Share or Menu (⋮) icon in your browser.</p>
              <p>2. Tap &apos;Add to Home Screen&apos;.</p>
            </>
          ) : (
            <>
              <p>1. Click the Install icon in your browser&apos;s address bar.</p>
              <p>2. Or open browser menu (⋮) and click &apos;Install Aapka Teacher&apos;.</p>
            </>
          )}
        </div>
      )}

      <div className="mt-4 grid grid-cols-[1.45fr_1fr] gap-2">
        <button
          type="button"
          onClick={() => void handleInstallClick()}
          className="flex items-center justify-center gap-1.5 whitespace-nowrap rounded-[25px] bg-[#FFAE00] px-3 py-2.5 text-xs font-semibold text-[#101010] transition-colors hover:bg-[#FF8000] sm:px-4 sm:text-sm"
        >
          <Download className="h-3.5 w-3.5 shrink-0 sm:h-4 sm:w-4" strokeWidth={2} />
          <span>Install / Add Shortcut</span>
        </button>
        <button
          type="button"
          onClick={handleDismiss}
          className="flex items-center justify-center whitespace-nowrap rounded-[25px] border-2 border-[#363636] bg-[#101010] px-3 py-2.5 text-xs font-semibold text-white transition-colors hover:border-[#FF8000] sm:px-4 sm:text-sm"
        >
          Not now
        </button>
      </div>
    </aside>
  );
}
