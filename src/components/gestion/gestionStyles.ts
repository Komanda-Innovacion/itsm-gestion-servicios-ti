import "@/components/intelligence-dashboard/intelligence.css";

/** Lenguaje visual oscuro sobrio (estilo Linear / Vercel) para el módulo de Gestión. */
export const GESTION_SURFACE =
  "ki-surface -m-4 min-h-[calc(100vh-4rem)] space-y-5 bg-[#0B0E14] p-4 text-slate-50 antialiased md:-m-6 md:p-6";

export const GESTION_CARD =
  "rounded-2xl border border-white/[0.06] bg-[#131722] text-slate-100 shadow-none";

export const GESTION_PANEL =
  "rounded-xl border border-white/[0.08] bg-white/[0.02] text-slate-100";

export const GESTION_INPUT =
  "h-9 rounded-lg border-white/[0.08] bg-[#0B0E14] text-sm text-slate-200 placeholder:text-slate-500 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus-visible:border-indigo-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/20 focus-visible:ring-offset-0";

export const GESTION_TEXTAREA =
  "min-h-24 rounded-lg border-white/[0.08] bg-[#0B0E14] text-sm text-slate-200 placeholder:text-slate-500 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus-visible:border-indigo-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/20 focus-visible:ring-offset-0";

export const GESTION_SELECT_TRIGGER =
  "h-9 rounded-lg border-white/[0.08] bg-[#0B0E14] text-sm text-slate-100 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:ring-offset-0 data-[state=open]:border-indigo-500";

export const GESTION_SELECT_CONTENT =
  "ki-portal rounded-xl border border-white/10 bg-[#131722] text-slate-200 shadow-2xl shadow-black/60";

export const GESTION_SELECT_ITEM =
  "rounded-lg text-slate-200 hover:bg-white/[0.08] focus:bg-white/[0.08] focus:text-slate-100 data-[highlighted]:bg-white/[0.08] data-[highlighted]:text-slate-100";

export const GESTION_POPOVER =
  "ki-portal rounded-xl border border-white/10 bg-[#171C2A] text-slate-100 shadow-2xl shadow-black/60";

export const GESTION_BUTTON_PRIMARY =
  "bg-indigo-600 text-white hover:bg-indigo-500 focus-visible:border-indigo-500 focus-visible:ring-2 focus-visible:ring-indigo-500/20 focus-visible:ring-offset-0";

export const GESTION_BUTTON_OUTLINE =
  "border-white/[0.08] bg-transparent text-slate-300 hover:bg-white/[0.06] hover:text-slate-100 focus-visible:border-indigo-500 focus-visible:ring-2 focus-visible:ring-indigo-500/20 focus-visible:ring-offset-0";

export const GESTION_BUTTON_GHOST =
  "text-slate-400 hover:bg-white/[0.06] hover:text-slate-100 focus-visible:ring-2 focus-visible:ring-indigo-500/20 focus-visible:ring-offset-0";

export const GESTION_BADGE_NEUTRAL = "border border-white/10 bg-white/[0.06] text-slate-300";

export const GESTION_BADGE_SUCCESS =
  "border border-emerald-500/20 bg-emerald-500/10 text-emerald-300";

export const GESTION_BADGE_WARNING = "border border-amber-500/20 bg-amber-500/10 text-amber-300";

export const GESTION_BADGE_DANGER = "border border-rose-500/20 bg-rose-500/10 text-rose-300";

export const GESTION_BADGE_INFO = "border border-indigo-500/20 bg-indigo-500/10 text-indigo-300";

export const GESTION_TABS_LIST =
  "inline-flex h-9 w-fit max-w-full items-center gap-1 overflow-x-auto overflow-y-hidden whitespace-nowrap rounded-lg border border-white/[0.06] bg-white/[0.03] p-1 text-slate-400";

export const GESTION_TAB_TRIGGER =
  "gap-1.5 whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-medium text-slate-400 transition-colors hover:text-slate-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/20 focus-visible:ring-offset-0 disabled:pointer-events-none disabled:opacity-50 data-[state=active]:bg-white/[0.08] data-[state=active]:text-slate-50 data-[state=active]:shadow-none";

export const GESTION_DIALOG_CONTENT =
  "flex max-h-[90vh] w-[calc(100%-2rem)] max-w-lg flex-col gap-0 overflow-hidden rounded-2xl border border-white/[0.08] bg-[#131722] p-0 text-slate-100 shadow-2xl shadow-black/60 sm:rounded-2xl sm:p-0 [&_button:focus-visible]:outline-none [&_button:focus-visible]:ring-2 [&_button:focus-visible]:ring-indigo-500/20 [&_button:focus-visible]:ring-offset-0 [&_input:focus-visible]:outline-none [&_input:focus-visible]:border-indigo-500 [&_input:focus-visible]:ring-2 [&_input:focus-visible]:ring-indigo-500/20 [&_input:focus-visible]:ring-offset-0 [&_textarea:focus-visible]:outline-none [&_textarea:focus-visible]:border-indigo-500 [&_textarea:focus-visible]:ring-2 [&_textarea:focus-visible]:ring-indigo-500/20 [&_textarea:focus-visible]:ring-offset-0 [&_select:focus-visible]:outline-none [&_select:focus-visible]:border-indigo-500 [&_select:focus-visible]:ring-2 [&_select:focus-visible]:ring-indigo-500/20 [&_select:focus-visible]:ring-offset-0";

export const GESTION_DIALOG_HEADER =
  "shrink-0 space-y-1.5 border-b border-white/[0.06] px-5 pb-4 pt-5 text-left";

export const GESTION_DIALOG_TITLE = "text-base font-semibold tracking-tight text-slate-100";

export const GESTION_DIALOG_DESCRIPTION = "text-xs leading-relaxed text-slate-400";

export const GESTION_DIALOG_BODY =
  "min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain px-5 py-4";

export const GESTION_DIALOG_FOOTER =
  "shrink-0 flex-row items-center justify-end gap-2 border-t border-white/[0.06] px-5 py-4 sm:space-x-0";

export const GESTION_SECTION =
  "space-y-3 rounded-xl border border-white/[0.08] bg-white/[0.02] p-3";

export const GESTION_LABEL = "text-xs font-medium text-slate-300";

export const GESTION_EMPTY =
  "flex flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-white/[0.08] bg-[#131722]/60 px-6 py-12 text-center text-slate-400";

export const GESTION_PROGRESS_TRACK = "h-1.5 w-full overflow-hidden rounded-full bg-white/[0.06]";

export const GESTION_PROGRESS_BAR = "h-full rounded-full bg-indigo-500 transition-all";
