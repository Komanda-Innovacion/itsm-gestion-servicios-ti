export interface CFDIInvoiceData {
  uuid: string;
  fecha: string;
  numeroFactura: string;
  rfcEmisor: string;
  nombreEmisor: string;
  rfcReceptor: string;
  nombreReceptor: string;
  subtotal: number;
  iva: number;
  total: number;
  tipoComprobante: string;
  formaPago: string;
  metodoPago: string;
  moneda: string;
  usoCfdi: string;
  regimenFiscalEmisor: string;
  regimenFiscalReceptor: string;
  descuento: number;
  otrosImpuestos: number;
}

export interface CFDIParseResult {
  success: boolean;
  data?: CFDIInvoiceData;
  error?: string;
}

export interface PDFExtractResult {
  success: boolean;
  data?: CFDIInvoiceData;
  error?: string;
}

export function parseCFDIXML(xmlContent: string): CFDIParseResult {
  try {
    const parser = new DOMParser();
    const xmlDoc = parser.parseFromString(xmlContent, "text/xml");

    const parseError = xmlDoc.querySelector("parsererror");
    if (parseError) {
      return { success: false, error: "XML inválido: " + parseError.textContent };
    }

    const namespaces = {
      cfdi: "http://www.sat.gob.mx/cfd/4",
      tfd: "http://www.sat.gob.mx/TimbreFiscalDigital",
    };

    const getElementText = (parent: Element, tagName: string, ns?: string): string => {
      let element: Element | null = null;
      if (ns) {
        element = parent.getElementsByTagNameNS(ns, tagName)[0];
      }
      if (!element) {
        element = parent.getElementsByTagName(tagName)[0];
      }
      if (!element) {
        element = parent.getElementsByTagNameNS("*", tagName)[0];
      }
      return element?.textContent?.trim() || "";
    };

    const getAttribute = (parent: Element, attr: string): string => {
      return parent.getAttribute(attr) || "";
    };

    const getCfdiElement = (tagName: string): Element | null => {
      let el = xmlDoc.getElementsByTagNameNS(namespaces["cfdi"], tagName)[0];
      if (!el) el = xmlDoc.getElementsByTagName(tagName)[0];
      if (!el) el = xmlDoc.getElementsByTagNameNS("*", tagName)[0];
      return el || null;
    };

    const cfdi = getCfdiElement("Comprobante");
    if (!cfdi) {
      return { success: false, error: "No se encontró el elemento Comprobante CFDI" };
    }

    const version = getAttribute(cfdi, "Version") || getAttribute(cfdi, "version");
    if (!version || (version !== "4.0" && version !== "3.3")) {
      return {
        success: false,
        error: "Versión de CFDI no soportada: " + version + ". Solo se soporta 3.3 y 4.0",
      };
    }

    const timbreFiscal =
      xmlDoc.getElementsByTagNameNS(namespaces["tfd"], "TimbreFiscalDigital")[0] ||
      xmlDoc.getElementsByTagName("TimbreFiscalDigital")[0] ||
      xmlDoc.getElementsByTagNameNS("*", "TimbreFiscalDigital")[0];

    const emisor = getCfdiElement("Emisor");
    const receptor = getCfdiElement("Receptor");
    const conceptos = getCfdiElement("Conceptos");
    const impuestos = getCfdiElement("Impuestos");

    if (!emisor || !receptor) {
      return { success: false, error: "CFDI incompleto: falta Emisor o Receptor" };
    }

    const uuid = timbreFiscal
      ? getAttribute(timbreFiscal, "UUID") || getAttribute(timbreFiscal, "IdComprobante")
      : "";
    const fecha = getAttribute(cfdi, "Fecha") || getAttribute(cfdi, "fecha");
    const numeroFactura = getAttribute(cfdi, "Folio") || getAttribute(cfdi, "folio") || "";
    const tipoComprobante =
      getAttribute(cfdi, "TipoDeComprobante") || getAttribute(cfdi, "tipoDeComprobante") || "I";
    const formaPago = getAttribute(cfdi, "FormaPago") || getAttribute(cfdi, "formaPago") || "";
    const metodoPago = getAttribute(cfdi, "MetodoPago") || getAttribute(cfdi, "metodoPago") || "";
    const moneda = getAttribute(cfdi, "Moneda") || getAttribute(cfdi, "moneda") || "MXN";
    const descuento = parseFloat(
      getAttribute(cfdi, "Descuento") || getAttribute(cfdi, "descuento") || "0",
    );

    const rfcEmisor = getAttribute(emisor, "Rfc") || getAttribute(emisor, "rfc");
    const nombreEmisor = getAttribute(emisor, "Nombre") || getAttribute(emisor, "nombre") || "";
    const regimenFiscalEmisor =
      getAttribute(emisor, "RegimenFiscal") || getAttribute(emisor, "regimenFiscal") || "";

    const rfcReceptor = getAttribute(receptor, "Rfc") || getAttribute(receptor, "rfc");
    const nombreReceptor =
      getAttribute(receptor, "Nombre") || getAttribute(receptor, "nombre") || "";
    const regimenFiscalReceptor =
      getAttribute(receptor, "RegimenFiscalReceptor") ||
      getAttribute(receptor, "regimenFiscalReceptor") ||
      "";
    const usoCfdi = getAttribute(receptor, "UsoCFDI") || getAttribute(receptor, "usoCFDI") || "";

    const subtotal = parseFloat(
      getAttribute(cfdi, "SubTotal") || getAttribute(cfdi, "subTotal") || "0",
    );

    let iva = 0;
    let otrosImpuestos = 0;

    if (impuestos) {
      const retenciones = impuestos.getElementsByTagNameNS("*", "Retencion");
      const traslados = impuestos.getElementsByTagNameNS("*", "Traslado");

      for (let i = 0; i < traslados.length; i++) {
        const tasa = parseFloat(
          getAttribute(traslados[i], "Tasa") || getAttribute(traslados[i], "tasa") || "0",
        );
        const impuesto = parseFloat(
          getAttribute(traslados[i], "Importe") || getAttribute(traslados[i], "importe") || "0",
        );
        if (tasa === 16 || tasa === 0.16) {
          iva += impuesto;
        } else {
          otrosImpuestos += impuesto;
        }
      }
    }

    const total = parseFloat(getAttribute(cfdi, "Total") || getAttribute(cfdi, "total") || "0");

    const cfdiData: CFDIInvoiceData = {
      uuid,
      fecha,
      numeroFactura,
      rfcEmisor,
      nombreEmisor,
      rfcReceptor,
      nombreReceptor,
      subtotal,
      iva,
      total,
      tipoComprobante,
      formaPago,
      metodoPago,
      moneda,
      usoCfdi,
      regimenFiscalEmisor,
      regimenFiscalReceptor,
      descuento,
      otrosImpuestos,
    };

    return { success: true, data: cfdiData };
  } catch (error) {
    return {
      success: false,
      error:
        "Error al parsear CFDI: " + (error instanceof Error ? error.message : "Error desconocido"),
    };
  }
}

export function extractInvoiceNumberFromText(text: string): string {
  const patterns = [
    /Folio:\s*([A-Z0-9-]+)/i,
    /Factura:\s*([A-Z0-9-]+)/i,
    /No\.\s*Factura:\s*([A-Z0-9-]+)/i,
    /Número de factura:\s*([A-Z0-9-]+)/i,
    /([A-Z]{3,4}-\d{4,}-\d{6,})/i,
  ];

  for (const pattern of patterns) {
    const match = text.match(pattern);
    if (match) {
      return match[1];
    }
  }

  return "";
}

export function extractDateFromText(text: string): string {
  const patterns = [/(\d{4}-\d{2}-\d{2})/, /(\d{2}\/\d{2}\/\d{4})/, /(\d{2}-\d{2}-\d{4})/];

  for (const pattern of patterns) {
    const match = text.match(pattern);
    if (match) {
      return match[1];
    }
  }

  return "";
}

export function extractAmountFromText(text: string): number {
  const patterns = [
    /\$\s*([\d,]+\.?\d*)/,
    /Total:\s*\$?\s*([\d,]+\.?\d*)/,
    /Importe:\s*\$?\s*([\d,]+\.?\d*)/,
  ];

  for (const pattern of patterns) {
    const match = text.match(pattern);
    if (match) {
      return parseFloat(match[1].replace(/,/g, ""));
    }
  }

  return 0;
}

export async function extractFromPDF(arrayBuffer: ArrayBuffer): Promise<PDFExtractResult> {
  try {
    const pdfjsLib = await import("pdfjs-dist");
    pdfjsLib.GlobalWorkerOptions.workerSrc = `https://unpkg.com/pdfjs-dist@${pdfjsLib.version}/build/pdf.worker.min.mjs`;

    const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
    let fullText = "";

    for (let i = 1; i <= pdf.numPages; i++) {
      const page = await pdf.getPage(i);
      const textContent = await page.getTextContent();
      const pageText = textContent.items.map((item: any) => item.str).join(" ");
      fullText += pageText + " ";
    }

    const uuidMatch = fullText.match(
      /[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}/,
    );
    const uuid = uuidMatch ? uuidMatch[0] : "";

    const rfcEmisorMatch =
      fullText.match(/RFC:\s*([A-Z]{3,4}\d{6}[A-Z0-9]{3})/i) ||
      fullText.match(/Emisor.*RFC[:\s]*([A-Z]{3,4}\d{6}[A-Z0-9]{3})/i);
    const rfcEmisor = rfcEmisorMatch ? rfcEmisorMatch[1].toUpperCase() : "";

    const rfcReceptorMatch =
      fullText.match(/RFC Receptor[:\s]*([A-Z]{3,4}\d{6}[A-Z0-9]{3})/i) ||
      fullText.match(/Receptor.*RFC[:\s]*([A-Z]{3,4}\d{6}[A-Z0-9]{3})/i);
    const rfcReceptor = rfcReceptorMatch ? rfcReceptorMatch[1].toUpperCase() : "";

    const nombreEmisorMatch = fullText.match(/Emisor[:\s]*([A-ZÀ-ÿ\s]+?)(?:RFC|$)/i);
    const nombreEmisor = nombreEmisorMatch ? nombreEmisorMatch[1].trim() : "";

    const nombreReceptorMatch = fullText.match(/Receptor[:\s]*([A-ZÀ-ÿ\s]+?)(?:RFC|$)/i);
    const nombreReceptor = nombreReceptorMatch ? nombreReceptorMatch[1].trim() : "";

    const fechaMatch = fullText.match(/(\d{4}-\d{2}-\d{2})/);
    const fecha = fechaMatch ? fechaMatch[1] : "";

    const numeroFacturaMatch =
      fullText.match(/Folio[:\s]*([A-Z0-9-]+)/i) || fullText.match(/Factura[:\s]*([A-Z0-9-]+)/i);
    const numeroFactura = numeroFacturaMatch ? numeroFacturaMatch[1] : "";

    const totalMatch = fullText.match(/Total[:\s]*\$?\s*([\d,]+\.?\d*)/i);
    const total = totalMatch ? parseFloat(totalMatch[1].replace(/,/g, "")) : 0;

    const subtotalMatch = fullText.match(/Subtotal[:\s]*\$?\s*([\d,]+\.?\d*)/i);
    const subtotal = subtotalMatch ? parseFloat(subtotalMatch[1].replace(/,/g, "")) : 0;

    const ivaMatch =
      fullText.match(/IVA[:\s]*\$?\s*([\d,]+\.?\d*)/i) ||
      fullText.match(/16%[:\s]*\$?\s*([\d,]+\.?\d*)/i);
    const iva = ivaMatch ? parseFloat(ivaMatch[1].replace(/,/g, "")) : 0;

    if (!uuid && !rfcEmisor && total === 0) {
      return {
        success: false,
        error: "No se pudieron extraer datos del PDF. Asegúrate de que sea un CFDI válido.",
      };
    }

    const cfdiData: CFDIInvoiceData = {
      uuid,
      fecha,
      numeroFactura,
      rfcEmisor,
      nombreEmisor,
      rfcReceptor,
      nombreReceptor,
      subtotal,
      iva,
      total,
      tipoComprobante: "I",
      formaPago: "",
      metodoPago: "",
      moneda: "MXN",
      usoCfdi: "",
      regimenFiscalEmisor: "",
      regimenFiscalReceptor: "",
      descuento: 0,
      otrosImpuestos: 0,
    };

    return { success: true, data: cfdiData };
  } catch (error) {
    return {
      success: false,
      error:
        "Error al procesar PDF: " + (error instanceof Error ? error.message : "Error desconocido"),
    };
  }
}
