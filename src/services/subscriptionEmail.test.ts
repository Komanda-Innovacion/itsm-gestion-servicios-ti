import { describe, expect, it } from "vite-plus/test";
import {
  accionRecomendada,
  CUERPO_EMAIL_DEFAULT,
  envolverEmailServicios,
} from "./subscriptionEmail";
import { renderPlantilla } from "./subscriptionLogic";

describe("plantilla de correo de Servicios", () => {
  it("envuelve el contenido en un marco claro y conserva el llamado a la acción", () => {
    const contenido = renderPlantilla(CUERPO_EMAIL_DEFAULT, {
      evento: "Nueva suscripción",
      nombre: "dominio-ejemplo.mx",
      accion: "Revisa la renovación en el ITSM.",
      proveedor: "Proveedor ejemplo",
      categoria: "Dominios",
      vencimiento: "2027-10-26",
      dias_restantes: "30",
      importe: "$1,614.04 (Anual)",
      responsable: "Equipo de TI",
      estado: "Activa",
      url: "https://sistemas.grupohorizonte.mx/servicios/suscripciones/ejemplo",
    });
    const html = envolverEmailServicios(contenido);

    expect(html).toContain('content="light only"');
    expect(html).toContain('bgcolor="#edf2f6"');
    expect(html).toContain("GRUPO HORIZONTE");
    expect(html).toContain("dominio-ejemplo.mx");
    expect(html).toContain(
      'href="https://sistemas.grupohorizonte.mx/servicios/suscripciones/ejemplo"',
    );
    expect(html).toContain("Revisar servicio en el ITSM");
    expect(html).not.toContain("%%CONTENIDO%%");
  });

  it("escapa los valores de variables insertados en el cuerpo", () => {
    const contenido = renderPlantilla(CUERPO_EMAIL_DEFAULT, {
      evento: "Aviso",
      nombre: "<script>alert(1)</script>",
    });
    const html = envolverEmailServicios(contenido);

    expect(html).toContain("&lt;script&gt;alert(1)&lt;/script&gt;");
    expect(html).not.toContain("<script>alert(1)</script>");
  });

  it("recomienda una acción coherente con cada tipo de evento", () => {
    expect(accionRecomendada("suscripcion_creada", 357)).toContain("quedó registrada");
    expect(accionRecomendada("renovacion_confirmada", 357)).toContain("nueva vigencia");
    expect(accionRecomendada("pago_registrado", 357)).toContain("periodo cubierto");
    expect(accionRecomendada("pago_vencido", -4)).toContain("pago de este periodo está vencido");
    expect(accionRecomendada("cambio_proveedor", 357)).toContain("proveedor asociado");
    expect(accionRecomendada("cambio_importe", 357)).toContain("importe");
    expect(accionRecomendada("cancelada", -4)).not.toContain("Renovar de inmediato");
    expect(accionRecomendada("vencida", -4)).toContain("Renovar de inmediato");
  });
});
