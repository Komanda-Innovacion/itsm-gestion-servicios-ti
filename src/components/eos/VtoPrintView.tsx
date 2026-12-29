import type { ReactNode } from "react";
import type { EosVto } from "@/types/eos";
import { formatearFechaHora } from "@/lib/eos";

interface VtoPrintViewProps {
  vto: EosVto | null;
}

function textoOVacio(valor: string | null | undefined): string {
  const limpio = (valor ?? "").trim();
  return limpio || "Sin definir";
}

function Seccion({
  titulo,
  children,
}: {
  titulo: string;
  children: ReactNode;
}) {
  return (
    <section className="eos-vto-print-section">
      <h2>{titulo}</h2>
      <div className="eos-vto-print-contenido">{children}</div>
    </section>
  );
}

/** Vista compacta de una página para imprimir/exportar el V/TO a PDF. */
export function VtoPrintView({ vto }: VtoPrintViewProps) {
  if (!vto) {
    return (
      <div className="eos-vto-print">
        <h1>V/TO</h1>
        <p>No hay un V/TO vigente para imprimir.</p>
      </div>
    );
  }

  const estrategia = vto.estrategia_mercado;
  const diferenciadores = (estrategia?.diferenciadores ?? [])
    .map((item) => item.trim())
    .filter((item) => item.length > 0);

  return (
    <div className="eos-vto-print">
      <header className="eos-vto-print-header">
        <div>
          <h1>V/TO — Vision/Traction Organizer</h1>
          <p>
            Versión {vto.version} · Vigente
            {vto.aprobado_en ? ` · Aprobado el ${formatearFechaHora(vto.aprobado_en)}` : ""}
          </p>
        </div>
        <p className="eos-vto-print-marca">EOS · Gestión TI</p>
      </header>

      <div className="eos-vto-print-grid">
        <Seccion titulo="1. Valores centrales">
          <p className="whitespace-pre-line">{textoOVacio(vto.valores_centrales)}</p>
        </Seccion>

        <Seccion titulo="2. Enfoque central">
          <p className="whitespace-pre-line">{textoOVacio(vto.enfoque_central)}</p>
        </Seccion>

        <Seccion titulo="3. Meta a 10 años">
          <p className="whitespace-pre-line">{textoOVacio(vto.meta_10_anios)}</p>
        </Seccion>

        <Seccion titulo="4. Estrategia de mercado">
          <p>
            <strong>Mercado objetivo:</strong> {textoOVacio(estrategia?.mercado_objetivo)}
          </p>
          <p>
            <strong>Diferenciadores:</strong>{" "}
            {diferenciadores.length > 0 ? diferenciadores.join(" · ") : "Sin definir"}
          </p>
          <p>
            <strong>Proceso probado:</strong> {textoOVacio(estrategia?.proceso_probado)}
          </p>
          <p>
            <strong>Garantía:</strong> {textoOVacio(estrategia?.garantia)}
          </p>
        </Seccion>

        <Seccion titulo="5. Imagen a 3 años">
          <p className="whitespace-pre-line">{textoOVacio(vto.imagen_3_anios)}</p>
        </Seccion>

        <Seccion titulo="6. Plan a 1 año">
          <p className="whitespace-pre-line">{textoOVacio(vto.plan_1_anio)}</p>
        </Seccion>

        <Seccion titulo="7. Rocks del trimestre">
          <p className="whitespace-pre-line">{textoOVacio(vto.rocks_trimestre)}</p>
        </Seccion>

        <Seccion titulo="8. Issues list">
          <p className="whitespace-pre-line">{textoOVacio(vto.issues_lista)}</p>
        </Seccion>
      </div>
    </div>
  );
}
