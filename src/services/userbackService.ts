const USERBACK_SCRIPT_SRC = "https://static.userback.io/widget/v1.js";
const USERBACK_TOKEN = (import.meta.env.VITE_USERBACK_TOKEN || "").trim();

declare global {
  interface Window {
    Userback?: UserbackGlobal;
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
  on_load?: (callback: () => void) => void;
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

const ensureScriptLoaded = (): Promise<UserbackGlobal | null> => {
  if (typeof window === "undefined" || !USERBACK_TOKEN) return Promise.resolve(null);
  if (scriptLoadingPromise) return scriptLoadingPromise;

  window.Userback = window.Userback || {};
  window.Userback.access_token = USERBACK_TOKEN;
  window.Userback.widget_settings = {
    ...window.Userback.widget_settings,
    trigger_type: "api",
  };

  window.Userback.on_load = () => {
    widgetReady = true;
    installLauncherHidingStyle();
  };

  scriptLoadingPromise = new Promise((resolve) => {
    const existing = document.querySelector(
      `script[src="${USERBACK_SCRIPT_SRC}"]`,
    ) as HTMLScriptElement | null;
    if (existing) {
      existing.addEventListener("load", () => resolve(window.Userback ?? null), { once: true });
      existing.addEventListener("error", () => resolve(null), { once: true });
      return;
    }

    const script = document.createElement("script");
    script.async = true;
    script.src = USERBACK_SCRIPT_SRC;
    script.onload = () => resolve(window.Userback ?? null);
    script.onerror = () => resolve(null);
    (document.head || document.body).appendChild(script);
  });

  return scriptLoadingPromise;
};

export const initializeUserback = (userData: UserbackUserData): Promise<UserbackGlobal | null> => {
  if (typeof window === "undefined") return Promise.resolve(null);

  if (!USERBACK_TOKEN) {
    // Sin token el widget queda desactivado: no inyectamos el script externo.
    return Promise.resolve(null);
  }

  window.Userback = window.Userback || {};
  window.Userback.access_token = USERBACK_TOKEN;

  if (widgetReady) {
    identifyUserbackUser(userData);
  } else {
    window.Userback.user_data = userData;
  }

  return ensureScriptLoaded();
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
