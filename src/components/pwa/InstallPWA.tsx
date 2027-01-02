import { useState, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Download, X, Smartphone, Check } from "lucide-react";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

const PWA_DISMISSED_KEY = "pwa-install-dismissed";

function wasInstallBannerDismissed(): boolean {
  try {
    return localStorage.getItem(PWA_DISMISSED_KEY) === "true";
  } catch {
    return false;
  }
}

export const InstallPWA = () => {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [showInstallBanner, setShowInstallBanner] = useState(false);
  const [dismissed, setDismissed] = useState(wasInstallBannerDismissed);
  const [isInstalled, setIsInstalled] = useState(false);
  const [isIOS, setIsIOS] = useState(false);

  useEffect(() => {
    // Check if already installed
    if (window.matchMedia("(display-mode: standalone)").matches) {
      setIsInstalled(true);
      return;
    }

    // Check if iOS
    const isIOSDevice = /iPad|iPhone|iPod/.test(navigator.userAgent);
    setIsIOS(isIOSDevice);

    // Listen for beforeinstallprompt
    const handleBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);

      // Check if user dismissed before
      if (!wasInstallBannerDismissed()) {
        setDismissed(false);
        setShowInstallBanner(true);
      }
    };

    // Listen for app installed
    const handleAppInstalled = () => {
      setIsInstalled(true);
      setShowInstallBanner(false);
      setDeferredPrompt(null);
    };

    window.addEventListener("beforeinstallprompt", handleBeforeInstall);
    window.addEventListener("appinstalled", handleAppInstalled);

    return () => {
      window.removeEventListener("beforeinstallprompt", handleBeforeInstall);
      window.removeEventListener("appinstalled", handleAppInstalled);
    };
  }, []);

  const handleInstall = async () => {
    if (!deferredPrompt) return;

    await deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;

    if (outcome === "accepted") {
      setIsInstalled(true);
    }

    setDeferredPrompt(null);
    setShowInstallBanner(false);
  };

  const handleDismiss = () => {
    setShowInstallBanner(false);
    setDismissed(true);
    try {
      localStorage.setItem(PWA_DISMISSED_KEY, "true");
    } catch {
      // localStorage might not be available
    }
  };

  if (isInstalled || dismissed) {
    return null;
  }

  if (!showInstallBanner && !isIOS) {
    return null;
  }

  return (
    <div className="fixed bottom-[calc(4.75rem+env(safe-area-inset-bottom))] left-3 right-3 z-50 animate-in slide-in-from-bottom-4 md:bottom-4 md:left-auto md:right-4 md:max-w-sm">
      <div className="flex items-center gap-2.5 rounded-xl border border-white/10 bg-[#131722]/95 px-3 py-2 text-slate-100 shadow-2xl shadow-black/80 backdrop-blur">
        <Smartphone className="h-4 w-4 shrink-0 text-indigo-400" aria-hidden="true" />
        <p className="min-w-0 flex-1 truncate text-xs text-slate-300">
          {isIOS ? (
            <>
              Instala la app:{" "}
              <span className="font-medium text-slate-100">Compartir → Añadir a inicio</span>
            </>
          ) : (
            <>
              <span className="font-medium text-slate-100">Instalar aplicación</span>{" "}
              <span className="text-slate-400">· acceso rápido</span>
            </>
          )}
        </p>
        {!isIOS && (
          <Button
            onClick={handleInstall}
            size="sm"
            className="h-8 shrink-0 gap-1.5 bg-indigo-600 px-3 text-xs text-white hover:bg-indigo-500"
          >
            <Download className="h-3.5 w-3.5" />
            Instalar
          </Button>
        )}
        <button
          type="button"
          onClick={handleDismiss}
          aria-label="Cerrar aviso de instalación"
          className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-white/[0.06] hover:text-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/40"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
};

export const InstallPWAButton = () => {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState(false);

  useEffect(() => {
    if (window.matchMedia("(display-mode: standalone)").matches) {
      setIsInstalled(true);
      return;
    }

    const handleBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    window.addEventListener("beforeinstallprompt", handleBeforeInstall);
    window.addEventListener("appinstalled", () => setIsInstalled(true));

    return () => {
      window.removeEventListener("beforeinstallprompt", handleBeforeInstall);
    };
  }, []);

  const handleInstall = async () => {
    if (!deferredPrompt) return;
    await deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === "accepted") {
      setIsInstalled(true);
    }
    setDeferredPrompt(null);
  };

  if (isInstalled) {
    return (
      <Button variant="outline" size="sm" disabled className="gap-2">
        <Check className="h-4 w-4" />
        Instalada
      </Button>
    );
  }

  if (!deferredPrompt) {
    return null;
  }

  return (
    <Button onClick={handleInstall} variant="outline" size="sm" className="gap-2">
      <Download className="h-4 w-4" />
      Instalar App
    </Button>
  );
};
