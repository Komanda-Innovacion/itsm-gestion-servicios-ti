/**
 * Estilos compartidos del módulo de Servicios (lenguaje oscuro e índigo de Komanda).
 *
 * Se centralizan las clases para que todas las vistas, sub-pestañas y modales
 * del módulo compartan superficies, foco, controles y botones consistentes.
 */

export const SERVICIOS_SURFACE =
  "ki-surface relative -m-4 min-h-[calc(100vh-4rem)] bg-[#0B0E14] p-4 text-slate-50 antialiased md:-m-6 md:p-6";

export const SERVICIOS_CARD =
  "rounded-xl border border-white/[0.06] bg-[#131722] text-slate-100 shadow-none";

export const SERVICIOS_INPUT =
  "h-9 rounded-lg border-white/[0.08] bg-[#0B0E14] text-sm text-slate-200 placeholder:text-slate-500 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 focus:outline-none focus-visible:border-indigo-500 focus-visible:ring-2 focus-visible:ring-indigo-500/20 focus-visible:ring-offset-0";

export const SERVICIOS_TEXTAREA =
  "rounded-lg border-white/[0.08] bg-[#0B0E14] text-sm text-slate-200 placeholder:text-slate-500 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 focus:outline-none focus-visible:border-indigo-500 focus-visible:ring-2 focus-visible:ring-indigo-500/20 focus-visible:ring-offset-0";

export const SERVICIOS_SELECT_TRIGGER =
  "rounded-lg border-white/[0.08] bg-[#0B0E14] text-sm text-slate-100 hover:bg-[#0B0E14] hover:text-slate-100 focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20 focus:outline-none focus:ring-offset-0 focus-visible:border-indigo-500 focus-visible:ring-2 focus-visible:ring-indigo-500/20 focus-visible:ring-offset-0 data-[state=open]:border-indigo-500";

export const SERVICIOS_SELECT_CONTENT =
  "ki-portal rounded-xl border-white/[0.08] bg-[#171C2A] text-slate-100 shadow-2xl shadow-black/60";

export const SERVICIOS_SELECT_ITEM =
  "rounded-lg hover:bg-white/[0.08] focus:bg-white/[0.08] focus:text-slate-100 data-[highlighted]:bg-white/[0.08] text-slate-100";

export const SERVICIOS_POPOVER =
  "ki-portal rounded-xl border-white/[0.08] bg-[#171C2A] text-slate-100 shadow-2xl shadow-black/60";

export const SERVICIOS_SWITCH =
  "border-white/20 focus-visible:ring-indigo-500/20 focus-visible:ring-offset-0 data-[state=checked]:border-indigo-500 data-[state=checked]:bg-indigo-600";

export const SERVICIOS_BUTTON_PRIMARY =
  "bg-indigo-600 hover:bg-indigo-500 text-white focus-visible:border-indigo-500 focus-visible:ring-2 focus-visible:ring-indigo-500/20 focus-visible:ring-offset-0";

export const SERVICIOS_BUTTON_OUTLINE =
  "border-white/[0.08] bg-transparent text-slate-300 hover:bg-white/[0.06] hover:text-slate-100 focus-visible:border-indigo-500 focus-visible:ring-2 focus-visible:ring-indigo-500/20 focus-visible:ring-offset-0";

export const SERVICIOS_BUTTON_GHOST =
  "text-slate-400 hover:bg-white/[0.06] hover:text-slate-100 focus-visible:ring-2 focus-visible:ring-indigo-500/20 focus-visible:ring-offset-0";

export const SERVICIOS_TABS_LIST =
  "inline-flex h-auto w-fit max-w-full flex-wrap items-center gap-1 rounded-lg border border-white/[0.06] bg-white/[0.03] p-1 text-slate-400";

export const SERVICIOS_TAB_TRIGGER =
  "gap-1.5 whitespace-nowrap rounded-md border-b-2 border-transparent px-3 py-1.5 text-xs font-medium text-slate-400 transition-colors hover:text-slate-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500/20 focus-visible:ring-offset-0 disabled:pointer-events-none disabled:opacity-50 data-[state=active]:border-indigo-500 data-[state=active]:bg-white/[0.08] data-[state=active]:text-slate-100 data-[state=active]:shadow-none";

export const SERVICIOS_DIALOG_CONTENT =
  "ki-portal rounded-2xl border-white/[0.08] bg-[#131722] text-slate-100 shadow-2xl shadow-black/60 sm:rounded-2xl [&_button]:focus-visible:outline-none [&_button]:focus-visible:ring-2 [&_button]:focus-visible:ring-indigo-500/20 [&_button]:focus-visible:ring-offset-0 [&_input]:focus-visible:outline-none [&_input]:focus-visible:border-indigo-500 [&_input]:focus-visible:ring-2 [&_input]:focus-visible:ring-indigo-500/20 [&_input]:focus-visible:ring-offset-0 [&_textarea]:focus-visible:outline-none [&_textarea]:focus-visible:border-indigo-500 [&_textarea]:focus-visible:ring-2 [&_textarea]:focus-visible:ring-indigo-500/20 [&_textarea]:focus-visible:ring-offset-0";

export const SERVICIOS_DIALOG_HEADER =
  "space-y-1.5 border-b border-white/[0.06] pb-3 text-left";

export const SERVICIOS_DIALOG_TITLE = "text-base font-semibold tracking-tight text-slate-100";

export const SERVICIOS_DIALOG_DESCRIPTION = "text-xs leading-relaxed text-slate-400";

export const SERVICIOS_DIALOG_FOOTER =
  "flex-row items-center justify-end gap-2 border-t border-white/[0.06] pt-4 sm:space-x-0";

export const SERVICIOS_LABEL = "text-xs font-medium text-slate-300";

export const SERVICIOS_TABLE_ROW = "border-white/[0.06] hover:bg-white/[0.04]";

export const SERVICIOS_EMPTY =
  "flex flex-col items-center justify-center gap-3 px-6 py-12 text-center text-slate-400";
