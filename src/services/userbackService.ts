const USERBACK_SCRIPT_SRC = "https://static.userback.io/widget/v1.js";
const USERBACK_TOKEN = (import.meta.env.VITE_USERBACK_TOKEN || "").trim();

declare global {
  interface Window {
    Userback?: UserbackGlobal;
    __userbackReady?: boolean;
  }
}

export interface UserbackUserData {
  id: string;
  info: {
    name?: string;
    email?: string;
    [key: string]: unknown;
  };
}

export interface UserbackWidgetSettings {
  trigger_type?: "page_load" | "api" | "url_match";
  [key: string]: unknown;
}

export type UserbackFeedbackType = "general" | "bug" | "feature_request";
export type UserbackDestination = "screenshot" | "video" | "form";

export interface UserbackGlobal {
  access_token?: string;
  user_data?: UserbackUserData;
  widget_settings?: UserbackWidgetSettings;
  on_load?: () => void;
  on_close?: (callback: () => void) => void;
  open?: (
    type?: UserbackFeedbackType,
    destination?: UserbackDestination,
    project_key?: string,
  ) => void;
  openForm?: (
    type: UserbackFeedbackType,
    destination: UserbackDestination,
    project_key?: string,
  ) => void;
  showLauncher?: (project_key?: string) => void;
  hideLauncher?: () => void;
  close?: () => void;
  identify?: (uid: string, attributes: Record<string, unknown>) => void;
  destroy?: () => void;
}

let scriptLoadingPromise: Promise<UserbackGlobal | null> | null = null;
let widgetReady = false;
let launcherStyleEl: HTMLStyleElement | null = null;

export const isUserbackEnabled = (): boolean => Boolean(USERBACK_TOKEN);

const identifyUserbackUser = (userData: UserbackUserData): void => {
  const instance = window.Userback;
  if (!instance) return;

  if (typeof instance.identify === "function") {
    const attributes: Record<string, string | number | boolean> = {};
    for (const [key, value] of Object.entries(userData.info)) {
      if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") {
        attributes[key] = value;
      }
    }
    instance.identify(userData.id, attributes);
    return;
  }

  instance.user_data = userData;
};

const installLauncherHidingStyle = (): void => {
  if (typeof document === "undefined" || launcherStyleEl) return;
  launcherStyleEl = document.createElement("style");
  launcherStyleEl.id = "userback-hide-launcher";
  launcherStyleEl.textContent = `
    #userback-launcher,
    .userback-launcher,
    [data-userback-launcher],
    [class*="userback"][class*="launcher"],
    #userback_button_container .userback-button,
    .userback-button {
      display: none !important;
      visibility: hidden !important;
      pointer-events: none !important;
    }
  `;
  document.head.appendChild(launcherStyleEl);
};

const launchFeedback = (instance: UserbackGlobal | undefined): void => {
  if (!instance) return;
  if (typeof instance.open === "function") {
    instance.open("general", "form");
    return;
  }
  instance.openForm?.("general", "form");
};

const markWidgetReady = (): void => {
  widgetReady = true;
  installLauncherHidingStyle();
};

const waitForWidgetReady = (
  resolve: (instance: UserbackGlobal | null) => void,
  timeoutMs = 8000,
): void => {
  const start = Date.now();
  const check = () => {
    if (window.__userbackReady || widgetReady) {
      markWidgetReady();
      resolve(window.Userback ?? null);
      return;
    }
    if (Date.now() - start >= timeoutMs) {
      resolve(window.Userback ?? null);
      return;
    }
    window.setTimeout(check, 150);
  };
  check();
};

const ensureScriptLoaded = (): Promise<UserbackGlobal | null> => {
  if (typeof window === "undefined" || !USERBACK_TOKEN) return Promise.resolve(null);
  if (scriptLoadingPromise) return scriptLoadingPromise;

  window.Userback = window.Userback || {};
  window.Userback.access_token = USERBACK_TOKEN;
  window.Userback.widget_settings = {
    ...window.Userback.widget_settings,
    trigger_type: "api",
  };

  if (window.__userbackReady) {
    markWidgetReady();
    scriptLoadingPromise = Promise.resolve(window.Userback ?? null);
    return scriptLoadingPromise;
  }

  scriptLoadingPromise = new Promise((resolve) => {
    let settled = false;
    const finish = (instance: UserbackGlobal | null) => {
      if (settled) return;
      settled = true;
      window.removeEventListener("userback:ready", handleReady);
      resolve(instance);
    };
    const handleReady = () => {
      markWidgetReady();
      finish(window.Userback ?? null);
    };

    window.addEventListener("userback:ready", handleReady);

    const previousOnLoad = window.Userback?.on_load;
    window.Userback!.on_load = () => {
      previousOnLoad?.();
      window.__userbackReady = true;
      window.dispatchEvent(new Event("userback:ready"));
    };

    const existing = document.querySelector(
      `script[src="${USERBACK_SCRIPT_SRC}"]`,
    ) as HTMLScriptElement | null;
    if (existing) {
      // El script ya está en el HTML: esperamos a que el widget marque "ready".
      existing.addEventListener("error", () => finish(null), { once: true });
      waitForWidgetReady(finish);
      return;
    }

    const script = document.createElement("script");
    script.async = true;
    script.src = USERBACK_SCRIPT_SRC;
    script.onload = () => waitForWidgetReady(finish);
    script.onerror = () => finish(null);
    (document.head || document.body).appendChild(script);
  });

  return scriptLoadingPromise;
};

export const initializeUserback = async (
  userData: UserbackUserData,
): Promise<UserbackGlobal | null> => {
  if (typeof window === "undefined") return null;

  if (!USERBACK_TOKEN) {
    // Sin token el widget queda desactivado: no inyectamos el script externo.
    return null;
  }

  window.Userback = window.Userback || {};
  window.Userback.access_token = USERBACK_TOKEN;

  if (widgetReady || window.__userbackReady) {
    markWidgetReady();
    identifyUserbackUser(userData);
    return window.Userback ?? null;
  }

  window.Userback.user_data = userData;
  const instance = await ensureScriptLoaded();
  if (instance) {
    identifyUserbackUser(userData);
  }
  return instance;
};

const pollForWidget = (timeoutMs = 8000): Promise<UserbackGlobal | null> => {
  return new Promise((resolve) => {
    if (widgetReady && window.Userback) {
      resolve(window.Userback);
      return;
    }

    const start = Date.now();
    const check = () => {
      if (widgetReady && window.Userback) {
        resolve(window.Userback);
        return;
      }
      if (Date.now() - start >= timeoutMs) {
        resolve(window.Userback ?? null);
        return;
      }
      window.setTimeout(check, 150);
    };
    check();
  });
};

export const openUserbackFeedback = async (): Promise<void> => {
  if (!USERBACK_TOKEN) {
    throw new Error("Userback no configurado");
  }
  const readyInstance = await pollForWidget();
  if (!readyInstance) {
    throw new Error("Userback widget no disponible");
  }
  launchFeedback(readyInstance);
};

export const hideUserbackLauncher = (): void => {
  if (typeof window === "undefined") return;
  window.Userback?.hideLauncher?.();
};

export const destroyUserback = (): void => {
  if (typeof window === "undefined") return;
  window.Userback?.destroy?.();
  scriptLoadingPromise = null;
  widgetReady = false;
  launcherStyleEl?.remove();
  launcherStyleEl = null;
};
