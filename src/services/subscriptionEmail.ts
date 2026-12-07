/** Plantilla y marco visual compartidos por los correos del módulo Servicios. */
import type { EventoSubscripcion } from "../types/subscription";

export const CUERPO_EMAIL_DEFAULT = `
<h1 style="margin:0 0 12px;color:#16324a;font-family:Arial,Helvetica,sans-serif;font-size:25px;line-height:1.25;font-weight:700;">
  {{evento}}: {{nombre}}
</h1>
<p style="margin:0 0 24px;color:#334b5f;font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:1.55;">
  {{accion}}
</p>
<p style="margin:0 0 10px;color:#16324a;font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:1.4;font-weight:700;">
  Datos del servicio
</p>
<table role="presentation" width="100%" border="0" cellpadding="0" cellspacing="0" style="width:100%;border-collapse:collapse;font-family:Arial,Helvetica,sans-serif;">
  <tr>
    <td style="width:38%;padding:11px 12px 11px 0;border-bottom:1px solid #e3eaf0;color:#526779;font-size:14px;line-height:1.4;">Proveedor</td>
    <td style="padding:11px 0;border-bottom:1px solid #e3eaf0;color:#18344a;font-size:14px;line-height:1.4;font-weight:700;">{{proveedor}}</td>
  </tr>
  <tr>
    <td style="padding:11px 12px 11px 0;border-bottom:1px solid #e3eaf0;color:#526779;font-size:14px;line-height:1.4;">Categoría</td>
    <td style="padding:11px 0;border-bottom:1px solid #e3eaf0;color:#18344a;font-size:14px;line-height:1.4;">{{categoria}}</td>
  </tr>
  <tr>
    <td style="padding:11px 12px 11px 0;border-bottom:1px solid #e3eaf0;color:#526779;font-size:14px;line-height:1.4;">Vencimiento</td>
    <td style="padding:11px 0;border-bottom:1px solid #e3eaf0;color:#18344a;font-size:14px;line-height:1.4;font-weight:700;">{{vencimiento}}</td>
  </tr>
  <tr>
    <td style="padding:11px 12px 11px 0;border-bottom:1px solid #e3eaf0;color:#526779;font-size:14px;line-height:1.4;">Días restantes</td>
    <td style="padding:11px 0;border-bottom:1px solid #e3eaf0;color:#18344a;font-size:14px;line-height:1.4;">{{dias_restantes}}</td>
  </tr>
  <tr>
    <td style="padding:11px 12px 11px 0;border-bottom:1px solid #e3eaf0;color:#526779;font-size:14px;line-height:1.4;">Importe por periodo</td>
    <td style="padding:11px 0;border-bottom:1px solid #e3eaf0;color:#18344a;font-size:14px;line-height:1.4;font-weight:700;">{{importe}}</td>
  </tr>
  <tr>
    <td style="padding:11px 12px 11px 0;border-bottom:1px solid #e3eaf0;color:#526779;font-size:14px;line-height:1.4;">Responsable</td>
    <td style="padding:11px 0;border-bottom:1px solid #e3eaf0;color:#18344a;font-size:14px;line-height:1.4;">{{responsable}}</td>
  </tr>
  <tr>
    <td style="padding:11px 12px 11px 0;color:#526779;font-size:14px;line-height:1.4;">Estado</td>
    <td style="padding:11px 0;color:#18344a;font-size:14px;line-height:1.4;font-weight:700;">{{estado}}</td>
  </tr>
</table>
<table role="presentation" border="0" cellpadding="0" cellspacing="0" style="margin-top:26px;border-collapse:separate;">
  <tr>
    <td align="center" bgcolor="#087b86" style="border-radius:6px;background-color:#087b86;">
      <a href="{{url}}" target="_blank" style="display:inline-block;padding:13px 20px;border:1px solid #087b86;border-radius:6px;color:#ffffff;font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.2;font-weight:700;text-align:center;text-decoration:none;">
        Revisar servicio en el ITSM
      </a>
    </td>
  </tr>
</table>`;

const EMAIL_SHELL = `<!doctype html>
<html lang="es">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="color-scheme" content="light only">
  <meta name="supported-color-schemes" content="light">
  <title>Notificación de servicios · Grupo Horizonte</title>
</head>
<body bgcolor="#edf2f6" style="margin:0;padding:0;background-color:#edf2f6;color:#18344a;font-family:Arial,Helvetica,sans-serif;-webkit-text-size-adjust:100%;">
  <table role="presentation" width="100%" border="0" cellpadding="0" cellspacing="0" bgcolor="#edf2f6" style="width:100%;border-collapse:collapse;background-color:#edf2f6;">
    <tr>
      <td align="center" style="padding:28px 12px;">
        <table role="presentation" width="600" border="0" cellpadding="0" cellspacing="0" bgcolor="#ffffff" style="width:100%;max-width:600px;border:1px solid #dce5ec;border-collapse:separate;border-spacing:0;background-color:#ffffff;">
          <tr>
            <td bgcolor="#12344d" style="padding:19px 28px;background-color:#12344d;">
              <table role="presentation" width="100%" border="0" cellpadding="0" cellspacing="0" style="width:100%;border-collapse:collapse;">
                <tr>
                  <td style="color:#ffffff;font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:1.35;font-weight:700;letter-spacing:.04em;">GRUPO HORIZONTE</td>
                  <td align="right" style="color:#d8e7ee;font-family:Arial,Helvetica,sans-serif;font-size:12px;line-height:1.35;">Gestión de servicios · ITSM</td>
                </tr>
              </table>
            </td>
          </tr>
          <tr>
            <td bgcolor="#ffffff" style="padding:30px 32px 32px;background-color:#ffffff;">
              %%CONTENIDO%%
            </td>
          </tr>
          <tr>
            <td bgcolor="#f5f8fa" style="padding:16px 28px;border-top:1px solid #e3eaf0;background-color:#f5f8fa;color:#526779;font-family:Arial,Helvetica,sans-serif;font-size:12px;line-height:1.5;">
              Enviado por el módulo de Gestión de Servicios del ITSM.
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;

/** Inserta el contenido ya procesado dentro de un marco legible en modo claro. */
export function envolverEmailServicios(contenidoHtml: string): string {
  return EMAIL_SHELL.replace("%%CONTENIDO%%", contenidoHtml);
}

/** Acción contextual del correo; evita sugerir renovaciones para otros eventos. */
export function accionRecomendada(
  evento: EventoSubscripcion,
  diasRestantes: number | null,
): string {
  if (evento === "vencida") {
    return "Renovar de inmediato para evitar la interrupción o pérdida del servicio.";
  }

  switch (evento) {
    case "suscripcion_creada":
      return "La suscripción quedó registrada. Revisa que el proveedor, la vigencia y el importe sean correctos.";
    case "proxima_vencer":
      return diasRestantes === 0
        ? "El servicio vence hoy. Revisa la renovación en el ITSM para evitar la interrupción."
        : "Revisar la renovación en el ITSM para evitar la interrupción del servicio.";
    case "renovacion_confirmada":
      return "La renovación quedó registrada. Consulta la nueva vigencia y el próximo cargo en el ITSM.";
    case "pago_registrado":
      return "El pago fue registrado. Consulta el detalle y el periodo cubierto en el ITSM.";
    case "pago_pendiente":
      return "Registrar el pago pendiente en el módulo de Gestión de Servicios.";
    case "pago_vencido":
      return "El pago de este periodo está vencido. Revisa el registro y gestiona el pago pendiente.";
    case "cancelada":
      return "Confirmar la cancelación y liberar recursos asociados.";
    case "cambio_proveedor":
      return "Se actualizó el proveedor asociado. Revisa sus datos en el registro del servicio.";
    case "cambio_importe":
      return "Se actualizó el importe. Revisa el monto y la periodicidad registrados en el ITSM.";
    case "error_notificacion":
      return "No se pudo enviar una notificación de este servicio. Revisa el centro de notificaciones del ITSM.";
    default:
      return "Consulta el registro del servicio en el ITSM para revisar los detalles de este aviso.";
  }
}
