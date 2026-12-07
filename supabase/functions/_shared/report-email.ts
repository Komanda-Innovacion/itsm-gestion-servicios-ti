// Kernel compartido de correos-reportes ITSM (semanal/mensual).
// Tema oscuro analítico + constructores de plantilla compatibles con
// Gmail / Outlook / Apple Mail (tablas + estilos inline).
// Extraído de send-weekly-summary; solo el mensual lo consume por ahora.

export const THEME = {
  BG: "#101216",
  CARD: "#1c1f24",
  CARDBORDER: "#2e333b",
  TRACK: "#2e333b",
  WHITE: "#ffffff",
  SECOND: "#a7abb3",
  FAINT: "#6d727b",
  VIOLET: "#b589d6",
  CYAN: "#36c5f0",
  MAGENTA: "#a161c2",
  TEAL: "#2eb886",
  GREEN: "#2bac76",
  RED: "#e01e5a",
  AMBER: "#f5c542",
  PAST: "#4a4f57",
} as const;

export function esc(s: unknown): string {
  return String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function fmtMoney(n: number): string {
  return new Intl.NumberFormat("es-MX", {
    style: "currency",
    currency: "MXN",
    maximumFractionDigits: 0,
  }).format(n || 0);
}

const MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];

/** "5 oct 2026" */
export function formatDayMonth(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  return `${d} ${MESES[m - 1]} ${y}`;
}

/** "5 oct" (sin año) */
export function formatDayMonthShort(iso: string): string {
  const [, m, d] = iso.split("-").map(Number);
  return `${d} ${MESES[m - 1]}`;
}

/** "octubre 2026" */
export function formatMonthYear(monthStart: string): string {
  const meses = [
    "enero",
    "febrero",
    "marzo",
    "abril",
    "mayo",
    "junio",
    "julio",
    "agosto",
    "septiembre",
    "octubre",
    "noviembre",
    "diciembre",
  ];
  const [y, m] = monthStart.split("-").map(Number);
  return `${meses[m - 1]} ${y}`;
}

export function toISODate(d: Date): string {
  return d.toISOString().split("T")[0];
}

export const plural = (n: number, one: string, many: string) =>
  n === 1 ? `1 ${one}` : `${n} ${many}`;

export const pct = (part: number, total: number) =>
  total > 0 ? Math.round((part / total) * 100) : 0;

/** "▲ 5 más / ▼ 3 menos en comparación con {periodLabel}" */
export function deltaLine(
  cur: number,
  prev: number,
  unit: string,
  goodWhenUp: boolean,
  periodLabel = "la semana pasada",
): string {
  const d = cur - prev;
  if (d === 0) {
    return `<span style="color:${THEME.FAINT};">— Sin cambios en comparación con ${periodLabel}</span>`;
  }
  const up = d > 0;
  const good = up === goodWhenUp;
  const color = good ? THEME.GREEN : THEME.RED;
  return `<span style="color:${color};font-weight:700;">${up ? "▲" : "▼"}</span> <span style="color:${THEME.SECOND};">${Math.abs(d)} ${unit} ${up ? "más" : "menos"} en comparación con ${periodLabel}</span>`;
}

/** Card con número grande + delta + contenido interno. */
export function card(
  accent: string,
  title: string,
  big: string,
  delta: string,
  inner: string,
): string {
  return `
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 14px 0;">
        <tr><td style="background:${THEME.CARD};border:1px solid ${THEME.CARDBORDER};border-radius:12px;padding:20px 22px 18px 22px;">
          <div style="font-size:16px;font-weight:700;color:${THEME.WHITE};"><span style="display:inline-block;width:10px;height:10px;border-radius:3px;background:${accent};margin-right:9px;"></span>${title}</div>
          <div style="font-size:46px;font-weight:700;color:${THEME.WHITE};line-height:1.15;margin:10px 0 2px 0;">${big}</div>
          <div style="font-size:13px;margin:0 0 8px 0;">${delta}</div>
          ${inner}
        </td></tr>
      </table>`;
}

/** Fila de distribución con punto de color + glosario opcional + valor a la derecha. */
export function legendRow(
  dot: string,
  label: string,
  right: string,
  last = false,
  desc = "",
): string {
  return `
      <tr>
        <td style="padding:9px 0;font-size:13px;color:#c9ccd1;${last ? "" : `border-bottom:1px solid ${THEME.CARDBORDER};`}">
          <span style="display:inline-block;width:9px;height:9px;border-radius:50%;background:${dot};margin-right:9px;"></span>${label}
          ${desc ? `<div style="font-size:11px;color:${THEME.FAINT};margin:2px 0 0 18px;">${desc}</div>` : ""}
        </td>
        <td align="right" valign="top" style="font-size:13px;color:${THEME.WHITE};font-weight:700;padding:9px 0;white-space:nowrap;${last ? "" : `border-bottom:1px solid ${THEME.CARDBORDER};`}">${right}</td>
      </tr>`;
}

/** Barra segmentada apilada (partes en % que suman ≤100). */
export function segBar(parts: Array<{ w: number; color: string }>): string {
  const cells = parts
    .map(
      (p) =>
        `<td width="${Math.max(p.w, 0)}%" bgcolor="${p.color}" style="font-size:0;line-height:8px;border-radius:4px;">&nbsp;</td>`,
    )
    .join("");
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:10px 0 4px 0;"><tr>${cells}<td bgcolor="${THEME.TRACK}" style="font-size:0;line-height:8px;border-radius:4px;">&nbsp;</td></tr></table>`;
}

/** Dos barras comparativas: periodo previo (gris) vs actual (acento). */
export function cmpBars(
  past: number,
  current: number,
  color: string,
  fmt: (n: number) => string,
  pastLabel = "La semana pasada",
  currentLabel = "Semana actual",
): string {
  const max = Math.max(1, past, current);
  const bar = (v: number, bg: string) => `
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:4px 0;"><tr>
          <td width="${pct(v, max)}%" bgcolor="${bg}" style="font-size:0;line-height:12px;border-radius:6px;">&nbsp;</td>
          <td style="font-size:0;line-height:0;">&nbsp;</td>
        </tr></table>`;
  return `
        <div style="font-size:12px;color:${THEME.FAINT};margin:10px 0 0 0;">${pastLabel}</div>
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
          <td>${bar(past, THEME.PAST)}</td>
          <td width="64" align="right" style="font-size:13px;color:${THEME.SECOND};padding-left:8px;">${fmt(past)}</td>
        </tr></table>
        <div style="font-size:12px;color:${THEME.FAINT};margin:6px 0 0 0;">${currentLabel}</div>
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
          <td>${bar(current, color)}</td>
          <td width="64" align="right" style="font-size:15px;color:${THEME.WHITE};font-weight:700;padding-left:8px;">${fmt(current)}</td>
        </tr></table>`;
}

/** Matriz de actividad: filas (semanas) × 7 días, tamaño del punto = volumen. */
export function dotMatrix(
  weeks: number[][],
  max: number,
  weekLabels: string[],
  accent = THEME.CYAN,
): string {
  const dayHeads = ["lun", "mar", "mié", "jue", "vie", "sáb", "dom"];
  const dot = (c: number) =>
    c === 0
      ? `<span style="color:#3a3f47;font-size:11px;">·</span>`
      : `<span style="color:${accent};font-size:${8 + Math.round((12 * c) / max)}px;line-height:1;">●</span>`;
  return `
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:8px 0 2px 0;">
        <tr>
          <td width="46"></td>
          ${dayHeads.map((d) => `<td align="center" style="font-size:10px;color:${THEME.FAINT};padding-bottom:4px;">${d}</td>`).join("")}
        </tr>
        ${weeks
          .map(
            (week, i) => `
        <tr>
          <td style="font-size:11px;color:${THEME.FAINT};padding:6px 6px 6px 0;white-space:nowrap;">${esc(weekLabels[i])}</td>
          ${week.map((c) => `<td align="center" style="padding:6px 0;">${dot(c)}</td>`).join("")}
        </tr>`,
          )
          .join("")}
      </table>`;
}

/** Caja "Requiere atención" (ámbar, solo si hay items). */
export function attentionBox(items: string[]): string {
  if (!items.length) return "";
  return `
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 14px 0;">
    <tr><td style="background:#241d08;border:1px solid #6b5518;border-radius:12px;padding:14px 18px;font-size:13px;color:#e8d9a8;">
      <b style="color:${THEME.AMBER};">Requiere atención</b>
      <ul style="margin:6px 0 0 0;padding-left:18px;">${items.map((a) => `<li style="margin:2px 0;">${a}</li>`).join("")}</ul>
    </td></tr>
  </table>`;
}

/** Botón CTA centrado a prueba de Outlook. */
export function ctaButton(href: string, label: string, bg = "#3b82f6"): string {
  return `
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:8px 0 4px 0;">
    <tr><td align="center">
      <table role="presentation" cellpadding="0" cellspacing="0"><tr>
        <td align="center" bgcolor="${bg}" style="border-radius:8px;">
          <a href="${href}" style="display:inline-block;padding:11px 26px;font-size:14px;font-weight:700;color:#ffffff;text-decoration:none;">${label}</a>
        </td>
      </tr></table>
    </td></tr>
  </table>`;
}

/** Encabezado del correo (kicker + título + veredicto) sobre fondo oscuro. */
export function reportHeader(kicker: string, title: string, verdictText: string): string {
  return `
<tr><td style="padding:6px 6px 16px 6px;">
  <div style="font-size:12px;color:${THEME.VIOLET};letter-spacing:1.4px;text-transform:uppercase;font-weight:700;">${esc(kicker)}</div>
  <h1 class="h1" style="margin:6px 0 4px 0;font-size:24px;line-height:1.25;color:${THEME.WHITE};font-weight:700;">${esc(title)}</h1>
  <p style="margin:8px 0 0 0;font-size:14px;line-height:1.55;color:${THEME.SECOND};">${esc(verdictText)}</p>
</td></tr>`;
}

/** Documento HTML completo con preheader oculto y media query móvil. */
export function emailDocument(preheader: string, bodyInner: string): string {
  return `<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="dark">
<style>
@media only screen and (max-width:480px){
  .content{padding:20px 14px 24px 14px !important;}
  .h1{font-size:21px !important;}
  .big{font-size:38px !important;}
}
</style>
</head>
<body style="margin:0;padding:0;background:${THEME.BG};font-family:Arial,Helvetica,sans-serif;color:#c9ccd1;">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;">${esc(preheader)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${THEME.BG};">
<tr><td align="center" style="padding:24px 12px;">
<!--[if mso]><table role="presentation" width="600" cellpadding="0" cellspacing="0"><tr><td><![endif]-->
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:640px;">
${bodyInner}
</table>
<!--[if mso]></td></tr></table><![endif]-->
</td></tr>
</table>
</body>
</html>`;
}
