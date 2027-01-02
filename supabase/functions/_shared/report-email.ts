// Kernel compartido de correos-reportes ITSM (semanal/mensual).
// Tema oscuro analítico con acento Índigo Komanda (#4F46E5) + constructores
// de plantilla compatibles con Gmail / Outlook / Apple Mail (tablas + estilos inline).
// Plantilla ejecutiva única para el Reporte Semanal y el Reporte Mensual.

export const THEME = {
  BG: "#101216",
  CARD: "#1c1f24",
  CARD_ALT: "#22262d",
  CARDBORDER: "#343b47",
  TRACK: "#2e333b",
  WHITE: "#ffffff",
  TEXT: "#d7dbe3",
  SECOND: "#a7abb3",
  FAINT: "#8f96a3",
  INDIGO: "#4F46E5",
  INDIGO_SOFT: "#818CF8",
  INDIGO_BORDER: "#4338CA",
  INDIGO_BG: "#1e1b4b",
  GREEN: "#34d399",
  RED: "#f87171",
  AMBER: "#fbbf24",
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

/**
 * Normaliza el título de un ticket a formato oración:
 * elimina prefijos "Re:" / "Fwd:" y convierte mayúsculas sostenidas
 * ("Re: FORMA DE PAGO CON TECLADO" → "Forma de pago con teclado").
 */
export function sentenceCaseTicketTitle(raw: unknown): string {
  let title = String(raw ?? "")
    .replace(/\s+/g, " ")
    .trim();
  let prev = "";
  const prefix = /^\s*(?:(?:re|fwd|fw)\s*:\s*)+/i;
  while (title !== prev) {
    prev = title;
    title = title.replace(prefix, "").trim();
  }
  if (!title) return "Sin título";

  const letters = title.match(/[A-Za-zÁÉÍÓÚÜÑáéíóúüñ]/g) ?? [];
  const upper = letters.filter((ch) => ch === ch.toUpperCase() && ch !== ch.toLowerCase()).length;
  const lower = letters.length - upper;
  const isShouting = letters.length > 0 && (lower === 0 || upper / letters.length > 0.75);
  if (isShouting) {
    const lowered = title.toLocaleLowerCase("es-MX");
    return lowered.charAt(0).toLocaleUpperCase("es-MX") + lowered.slice(1);
  }
  return title.charAt(0).toLocaleUpperCase("es-MX") + title.slice(1);
}

/** Card compacta con título + cifra principal + subtítulo + contenido interno. */
export function card(
  accent: string,
  title: string,
  big: string,
  delta: string,
  inner: string,
): string {
  return `
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 14px 0;">
        <tr><td bgcolor="${THEME.CARD}" style="background-color:${THEME.CARD};border:1px solid ${THEME.CARDBORDER};border-radius:12px;padding:18px 20px 16px 20px;">
          <div style="font-size:15px;font-weight:700;color:${THEME.WHITE};"><span style="display:inline-block;width:9px;height:9px;border-radius:2px;background-color:${accent};margin-right:9px;"></span>${title}</div>
          <div style="font-size:40px;font-weight:700;color:${THEME.WHITE};line-height:1.15;margin:8px 0 2px 0;">${big}</div>
          <div style="font-size:12px;color:${THEME.SECOND};margin:0 0 8px 0;">${delta}</div>
          ${inner}
        </td></tr>
      </table>`;
}

/**
 * Panel ejecutivo compacto: título a la izquierda y cifra principal opcional
 * a la derecha. La cifra debe corresponder a la métrica que se muestra dentro.
 */
export function panel(
  title: string,
  big: string,
  subtitle: string,
  inner: string,
  accent = THEME.INDIGO,
): string {
  return `
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 14px 0;">
        <tr><td bgcolor="${THEME.CARD}" style="background-color:${THEME.CARD};border:1px solid ${THEME.CARDBORDER};border-radius:12px;padding:18px 20px;">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
            <tr>
              <td valign="top">
                <div style="font-size:15px;font-weight:700;color:${THEME.WHITE};line-height:1.3;"><span style="display:inline-block;width:9px;height:9px;border-radius:2px;background-color:${accent};margin-right:9px;"></span>${esc(title)}</div>
                ${subtitle ? `<div style="font-size:12px;color:${THEME.FAINT};margin:3px 0 0 18px;">${subtitle}</div>` : ""}
              </td>
              ${big ? `<td align="right" valign="top" style="padding-left:12px;font-size:20px;font-weight:700;color:${THEME.WHITE};white-space:nowrap;">${big}</td>` : ""}
            </tr>
          </table>
          ${inner ? `<div style="margin-top:12px;">${inner}</div>` : ""}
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
        <td style="padding:9px 0;font-size:13px;color:${THEME.TEXT};${last ? "" : `border-bottom:1px solid ${THEME.CARDBORDER};`}">
          <span style="display:inline-block;width:9px;height:9px;border-radius:50%;background-color:${dot};margin-right:9px;"></span>${label}
          ${desc ? `<div style="font-size:11px;color:${THEME.FAINT};margin:2px 0 0 18px;">${desc}</div>` : ""}
        </td>
        <td align="right" valign="top" style="font-size:13px;color:${THEME.WHITE};font-weight:700;padding:9px 0;white-space:nowrap;${last ? "" : `border-bottom:1px solid ${THEME.CARDBORDER};`}">${right}</td>
      </tr>`;
}

/** Barra horizontal limpia con etiqueta, pista y conteo alineado a la derecha. */
export function barRow(
  label: string,
  value: number,
  max: number,
  color: string,
  displayValue = String(value),
): string {
  const width = Math.max(4, pct(value, max));
  return `
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:8px 0;">
        <tr>
          <td width="42%" style="font-size:12px;line-height:1.35;color:${THEME.SECOND};padding-right:10px;">${esc(label)}</td>
          <td style="vertical-align:middle;">
            <table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="${THEME.TRACK}" style="background-color:${THEME.TRACK};border-radius:4px;">
              <tr>
                <td width="${width}%" bgcolor="${color}" style="height:8px;line-height:8px;font-size:0;border-radius:4px;">&nbsp;</td>
                <td style="height:8px;line-height:8px;font-size:0;">&nbsp;</td>
              </tr>
            </table>
          </td>
          <td width="52" align="right" style="font-size:12px;font-weight:700;color:${THEME.WHITE};padding-left:8px;white-space:nowrap;">${displayValue}</td>
        </tr>
      </table>`;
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

/** Caja "Requiere atención" (ámbar, solo si hay items). */
export function attentionBox(items: string[]): string {
  if (!items.length) return "";
  return `
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 14px 0;">
    <tr><td bgcolor="#2a220d" style="background-color:#2a220d;border:1px solid #785a16;border-radius:12px;padding:14px 18px;font-size:13px;line-height:1.55;color:#f3e3b6;">
      <b style="color:${THEME.AMBER};">Requiere atención</b>
      <ul style="margin:6px 0 0 0;padding-left:18px;">${items.map((a) => `<li style="margin:3px 0;">${a}</li>`).join("")}</ul>
    </td></tr>
  </table>`;
}

/** Botón CTA centrado a prueba de Outlook. */
export function ctaButton(href: string, label: string, bg = THEME.INDIGO): string {
  return `
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:8px 0 4px 0;">
    <tr><td align="center">
      <table role="presentation" cellpadding="0" cellspacing="0"><tr>
        <td align="center" bgcolor="${bg}" style="background-color:${bg};border-radius:8px;">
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
  <div style="font-size:13px;color:${THEME.INDIGO};letter-spacing:1.6px;text-transform:uppercase;font-weight:700;">${esc(kicker)}</div>
  <h1 class="h1" style="margin:6px 0 4px 0;font-size:24px;line-height:1.25;color:${THEME.WHITE};font-weight:700;">${esc(title)}</h1>
  <p style="margin:8px 0 0 0;font-size:14px;line-height:1.55;color:${THEME.SECOND};">${esc(verdictText)}</p>
</td></tr>`;
}

/** Sello de variación vs periodo anterior. */
export function deltaBadge(
  delta: number,
  goodWhenUp: boolean,
  label = "vs periodo anterior",
): string {
  if (delta === 0) {
    return `<span style="color:${THEME.FAINT};">Sin cambios ${esc(label)}</span>`;
  }
  const up = delta > 0;
  const good = up === goodWhenUp;
  const color = good ? THEME.GREEN : THEME.RED;
  return `<span style="color:${color};font-weight:700;">${up ? "▲" : "▼"} ${Math.abs(delta)}</span> <span style="color:${THEME.SECOND};">${esc(label)}</span>`;
}

/** Tarjeta principal del Resumen ejecutivo: tasa de resolución + contexto. */
export function executiveSummaryBlock(rate: string, text: string, meta = ""): string {
  return `
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 14px 0;">
    <tr><td bgcolor="${THEME.CARD}" style="background-color:${THEME.CARD};border:1px solid ${THEME.CARDBORDER};border-radius:12px;padding:20px 22px;">
      <div style="font-size:11px;font-weight:700;letter-spacing:1px;text-transform:uppercase;color:${THEME.INDIGO_SOFT};">Resumen ejecutivo</div>
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:8px;"><tr>
        <td width="34%" valign="top">
          <div style="font-size:44px;font-weight:700;line-height:1.05;color:${THEME.WHITE};">${esc(rate)}</div>
          <div style="font-size:12px;color:${THEME.SECOND};margin-top:4px;">Tasa de resolución</div>
        </td>
        <td valign="middle" style="padding-left:18px;font-size:13px;line-height:1.6;color:${THEME.TEXT};">
          ${text}
          ${meta ? `<div style="font-size:12px;color:${THEME.SECOND};margin-top:6px;">${meta}</div>` : ""}
        </td>
      </tr></table>
    </td></tr>
  </table>`;
}

export interface PulseCell {
  label: string;
  value: string;
  meta?: string;
}

export interface PulseMetrics {
  ticketsCreated: number;
  ticketsResolved: number;
  prevTicketsCreated?: number;
  prevTicketsResolved?: number;
  backlog: number;
  backlogDelta: number;
  slaResp: string;
  slaRes: string;
  slaRespDetail?: string;
  slaResDetail?: string;
  mtta: string;
  mttr: string;
  firstResponseCount?: number;
  sections?: Record<string, boolean>;
  periodLabel?: string;
}

/** Arma las 4 celdas del grid Pulso operativo con el mismo criterio en ambos reportes. */
export function buildPulseCells(metrics: PulseMetrics): PulseCell[] {
  const on = (key: string) => !metrics.sections || metrics.sections[key] !== false;
  const periodLabel = metrics.periodLabel ?? "vs periodo anterior";
  const cells: PulseCell[] = [];

  if (on("tickets")) {
    const prev =
      metrics.prevTicketsCreated !== undefined && metrics.prevTicketsResolved !== undefined
        ? `${metrics.prevTicketsCreated} creados · ${metrics.prevTicketsResolved} resueltos en el periodo anterior`
        : "";
    cells.push({
      label: "Tickets",
      value: `${metrics.ticketsCreated} creados · ${metrics.ticketsResolved} resueltos`,
      meta: prev,
    });
  }
  if (on("backlog")) {
    cells.push({
      label: "Backlog al cierre",
      value: String(metrics.backlog),
      meta: deltaBadge(metrics.backlogDelta, false, periodLabel),
    });
  }
  if (on("sla")) {
    cells.push({
      label: "Cumplimiento SLA",
      value: `${metrics.slaResp} resp · ${metrics.slaRes} res`,
      meta: [metrics.slaRespDetail, metrics.slaResDetail].filter(Boolean).join(" · "),
    });
  }
  if (on("response_times")) {
    cells.push({
      label: "Tiempos promedio",
      value: `MTTA ${metrics.mtta} · MTTR ${metrics.mttr}`,
      meta:
        metrics.firstResponseCount !== undefined
          ? `${metrics.firstResponseCount} ticket${metrics.firstResponseCount === 1 ? "" : "s"} con primera respuesta`
          : "",
    });
  }
  return cells;
}

/** Grid compacto 2x2 del Pulso operativo. */
export function pulseGrid(cells: PulseCell[], subtitle = "Indicadores clave del periodo"): string {
  if (!cells.length) return "";
  const cellHtml = (cell: PulseCell) => `
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="${THEME.CARD_ALT}" style="background-color:${THEME.CARD_ALT};border:1px solid ${THEME.CARDBORDER};border-radius:10px;">
          <tr><td style="padding:12px 14px;">
            <div style="font-size:10px;font-weight:700;letter-spacing:.6px;text-transform:uppercase;color:${THEME.FAINT};">${esc(cell.label)}</div>
            <div style="font-size:17px;font-weight:700;line-height:1.25;color:${THEME.WHITE};margin-top:4px;">${cell.value}</div>
            ${cell.meta ? `<div style="font-size:11px;line-height:1.45;color:${THEME.SECOND};margin-top:4px;">${cell.meta}</div>` : ""}
          </td></tr>
        </table>`;

  const rows: string[] = [];
  for (let i = 0; i < cells.length; i += 2) {
    rows.push(`
      <tr>
        <td width="50%" valign="top" style="padding:0 6px 12px 0;">${cellHtml(cells[i])}</td>
        <td width="50%" valign="top" style="padding:0 0 12px 6px;">${cells[i + 1] ? cellHtml(cells[i + 1]) : "&nbsp;"}</td>
      </tr>`);
  }

  return `
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 14px 0;">
    <tr><td bgcolor="${THEME.CARD}" style="background-color:${THEME.CARD};border:1px solid ${THEME.CARDBORDER};border-radius:12px;padding:18px 20px 8px 20px;">
      <div style="font-size:15px;font-weight:700;color:${THEME.WHITE};"><span style="display:inline-block;width:9px;height:9px;border-radius:2px;background-color:${THEME.INDIGO};margin-right:9px;"></span>Pulso operativo</div>
      <div style="font-size:12px;color:${THEME.FAINT};margin:3px 0 12px 18px;">${esc(subtitle)}</div>
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0">${rows.join("")}</table>
    </td></tr>
  </table>`;
}

/** Panel de tickets vencidos: en cero se muestra una línea compacta, sin tarjeta extendida. */
export function overdueSection(count: number, inner = "", subtitle = "Top 5 más urgentes"): string {
  if (count <= 0) {
    return `
  <p style="font-size:13px;line-height:1.5;color:${THEME.SECOND};margin:0 0 14px 0;">0 tickets vencidos por SLA</p>`;
  }
  return panel("Tickets vencidos por SLA", String(count), subtitle, inner);
}

/** Panel de antigüedad de pendientes: si no hay backlog muestra una sola línea limpia. */
export function agingSection(backlog: number, averageLabel: string, inner = ""): string {
  if (backlog <= 0) {
    return `
  <p style="font-size:13px;line-height:1.5;color:${THEME.GREEN};margin:0 0 14px 0;font-weight:700;">Operación al corriente: 0 tickets pendientes ✓</p>`;
  }
  return panel(
    "Antigüedad de pendientes",
    averageLabel,
    "Antigüedad promedio de tickets abiertos",
    inner,
  );
}

/** Comparativa explícita periodo actual vs anterior por concepto. */
export function periodComparisonPanel(
  title: string,
  subtitle: string,
  rows: Array<{ label: string; current: number; previous: number; unit: string }>,
  previousLabel = "Periodo anterior",
  currentLabel = "Periodo actual",
): string {
  if (!rows.length) return "";
  const inner = rows
    .map(
      (row) => `
    <div style="margin:4px 0 12px 0;">
      <div style="font-size:11px;color:${THEME.FAINT};text-transform:uppercase;letter-spacing:.6px;margin:0 0 2px 0;">${esc(row.label)}</div>
      <div style="font-size:13px;color:${THEME.WHITE};font-weight:700;">${row.current} ${esc(row.unit)} vs ${row.previous} periodo anterior</div>
      ${cmpBars(row.previous, row.current, THEME.INDIGO, (n) => String(n), previousLabel, currentLabel)}
    </div>`,
    )
    .join("");
  return panel(title, String(rows[0]?.current ?? 0), subtitle, inner);
}

export interface ExecutiveReportInput {
  kicker?: string;
  title: string;
  verdict: string;
  preheader: string;
  summaryHtml?: string;
  attention: string[];
  pulse: PulseCell[];
  pulseSubtitle?: string;
  sectionsHtml?: string;
  ctaHref: string;
  ctaLabel?: string;
  footer: string;
}

/**
 * Plantilla ejecutiva única para Reporte Semanal y Reporte Mensual:
 * Encabezado + Resumen ejecutivo + Requiere atención + Pulso operativo 2x2 + secciones + CTA índigo.
 */
export function renderExecutiveReport(input: ExecutiveReportInput): string {
  const bodyInner = `
${reportHeader(input.kicker ?? "KOMANDA · ITSM", input.title, input.verdict)}
<tr><td>
  ${input.summaryHtml ?? ""}
  ${attentionBox(input.attention)}
  ${pulseGrid(input.pulse, input.pulseSubtitle)}
  ${input.sectionsHtml ?? ""}
  ${ctaButton(input.ctaHref, input.ctaLabel ?? "Ver estadísticas", THEME.INDIGO)}
  <p style="font-size:11px;line-height:1.6;color:${THEME.FAINT};margin:14px 6px 0 6px;">${esc(input.footer)}</p>
</td></tr>`;
  return emailDocument(input.preheader, bodyInner);
}

/** Documento HTML completo con preheader oculto y media query móvil. */
export function emailDocument(preheader: string, bodyInner: string): string {
  return `<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="dark light">
<meta name="supported-color-schemes" content="dark light">
<style>
@media only screen and (max-width:480px){
  .content{padding:20px 14px 24px 14px !important;}
  .h1{font-size:21px !important;}
  .big{font-size:38px !important;}
}
</style>
</head>
<body style="margin:0;padding:0;background-color:${THEME.BG};font-family:Arial,Helvetica,sans-serif;color:${THEME.TEXT};">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;">${esc(preheader)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" bgcolor="${THEME.BG}" style="background-color:${THEME.BG};">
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
