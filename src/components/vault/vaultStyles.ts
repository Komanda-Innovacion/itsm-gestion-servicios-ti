/**
 * Estilos compartidos del módulo Bóveda (lenguaje oscuro e índigo de Komanda).
 *
 * Se centralizan las clases para que las vistas, pantallas de desbloqueo y
 * modales del módulo compartan superficies, foco, controles y botones.
 */
import "@/components/intelligence-dashboard/intelligence.css";

export const VAULT_SURFACE =
  "ki-surface relative -m-4 min-h-[calc(100vh-4rem)] bg-[#0B0E14] p-4 text-slate-50 antialiased md:-m-6 md:p-6";

export const VAULT_CARD =
  "rounded-2xl border border-white/[0.06] bg-[#131722] text-slate-100 shadow-none";

export const VAULT_PANEL =
  "rounded-xl border border-white/[0.06] bg-white/[0.02] text-slate-100";

export const VAULT_INPUT =
  "rounded-lg border-white/[0.08] bg-[#0B0E14] text-sm text-slate-200 placeholder:text-slate-500 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus-visible:border-indigo-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/20 focus-visible:ring-offset-0";

export const VAULT_TEXTAREA =
  "rounded-lg border-white/[0.08] bg-[#0B0E14] text-sm text-slate-200 placeholder:text-slate-500 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus-visible:border-indigo-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/20 focus-visible:ring-offset-0";

export const VAULT_SELECT_TRIGGER =
  "h-10 rounded-lg border-white/[0.08] bg-[#0B0E14] text-sm text-slate-100 hover:bg-[#0B0E14] hover:text-slate-100 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:ring-offset-0 focus-visible:border-indigo-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/20 focus-visible:ring-offset-0 data-[state=open]:border-indigo-500";

export const VAULT_SELECT_CONTENT =
  "ki-portal rounded-xl border border-white/[0.08] bg-[#171C2A] text-slate-100 shadow-2xl shadow-black/60";

export const VAULT_SELECT_ITEM =
  "rounded-lg text-slate-100 hover:bg-white/[0.08] focus:bg-white/[0.08] focus:text-slate-100 data-[highlighted]:bg-white/[0.08] data-[highlighted]:text-slate-100";

export const VAULT_MENU_CONTENT =
  "ki-portal rounded-xl border border-white/[0.08] bg-[#171C2A] text-slate-100 shadow-2xl shadow-black/60";

export const VAULT_MENU_ITEM =
  "rounded-lg text-slate-300 focus:bg-white/[0.08] focus:text-slate-100 data-[highlighted]:bg-white/[0.08] data-[highlighted]:text-slate-100";

export const VAULT_BUTTON_PRIMARY =
  "bg-indigo-600 text-white hover:bg-indigo-500 focus-visible:border-indigo-500 focus-visible:ring-2 focus-visible:ring-indigo-500/20 focus-visible:ring-offset-0";

export const VAULT_BUTTON_OUTLINE =
  "border-white/[0.08] bg-transparent text-slate-300 hover:bg-white/[0.06] hover:text-slate-100 focus-visible:border-indigo-500 focus-visible:ring-2 focus-visible:ring-indigo-500/20 focus-visible:ring-offset-0";

export const VAULT_BUTTON_GHOST =
  "text-slate-400 hover:bg-white/[0.08] hover:text-slate-100 focus-visible:ring-2 focus-visible:ring-indigo-500/20 focus-visible:ring-offset-0";

export const VAULT_SWITCH =
  "border-white/20 focus-visible:ring-indigo-500/20 focus-visible:ring-offset-0 data-[state=checked]:border-indigo-500 data-[state=checked]:bg-indigo-600";

export const VAULT_DIALOG_CONTENT =
  "ki-portal rounded-2xl border-white/[0.08] bg-[#131722] text-slate-100 shadow-2xl shadow-black/60 sm:rounded-2xl [&_button]:focus-visible:outline-none [&_button]:focus-visible:ring-2 [&_button]:focus-visible:ring-indigo-500/20 [&_button]:focus-visible:ring-offset-0 [&_input]:focus-visible:outline-none [&_input]:focus-visible:border-indigo-500 [&_input]:focus-visible:ring-2 [&_input]:focus-visible:ring-indigo-500/20 [&_input]:focus-visible:ring-offset-0 [&_textarea]:focus-visible:outline-none [&_textarea]:focus-visible:border-indigo-500 [&_textarea]:focus-visible:ring-2 [&_textarea]:focus-visible:ring-indigo-500/20 [&_textarea]:focus-visible:ring-offset-0 [&>button]:text-slate-400 [&>button:hover]:text-slate-100";

export const VAULT_DIALOG_HEADER =
  "min-w-0 space-y-1.5 border-b border-white/[0.06] pb-3 pr-7 text-left";

export const VAULT_DIALOG_TITLE = "text-base font-semibold tracking-tight text-slate-100";

export const VAULT_DIALOG_DESCRIPTION =
  "whitespace-normal break-words text-xs leading-relaxed text-slate-400";

export const VAULT_DIALOG_FOOTER =
  "flex-row items-center justify-end gap-2 border-t border-white/[0.06] pt-4 sm:space-x-0";

export const VAULT_LABEL = "text-xs font-medium text-slate-300";
