/**
 * Shell de las pantallas del módulo de Servicios.
 *
 * Encabezado + navegación interna + contenido. Centraliza el espaciado y el
 * orden de la barra de sección para que todas las submódulas compartan la
 * misma anatomía y el usuario sepa siempre dónde está.
 */
import { Link } from "react-router-dom";
import { ChevronRight } from "lucide-react";
import { PageHeader } from "@/components/endpoints/endpoint-ui";
import { cn } from "@/lib/utils";
import { ServiciosNav } from "./ServiciosNav";

export interface MigasServicios {
  etiqueta: string;
  to?: string;
}

export const ServiciosPage = ({
  title,
  description,
  actions,
  migas,
  children,
  sinNavegacion = false,
}: {
  title: string;
  description?: string;
  actions?: React.ReactNode;
  /** Migas de pan sobre el título (p. ej. Suscripciones › Amazon AWS). */
  migas?: MigasServicios[];
  children: React.ReactNode;
  /** Oculta la barra de sección (uso puntual). */
  sinNavegacion?: boolean;
}) => (
  <div className="container mx-auto space-y-5 p-4 md:p-6">
    <PageHeader
      title={title}
      description={description}
      actions={actions}
      above={
        migas && migas.length > 0 ? (
          <nav aria-label="Ruta de navegación" className="mb-1.5">
            <ol className="flex flex-wrap items-center gap-1 text-xs text-muted-foreground">
              {migas.map((miga, i) => (
                <li key={`${miga.etiqueta}-${i}`} className="flex items-center gap-1">
                  {i > 0 && <ChevronRight className="h-3 w-3" aria-hidden />}
                  {miga.to ? (
                    <Link to={miga.to} className="rounded transition-colors hover:text-foreground">
                      {miga.etiqueta}
                    </Link>
                  ) : (
                    <span className="font-medium text-foreground">{miga.etiqueta}</span>
                  )}
                </li>
              ))}
            </ol>
          </nav>
        ) : null
      }
    />
    {!sinNavegacion && <ServiciosNav />}
    {children}
  </div>
);

/** Tarjeta de contenido con título consistente en todo el módulo. */
export const ServiciosCard = ({
  titulo,
  descripcion,
  acciones,
  className,
  cuerpoClassName,
  children,
}: {
  titulo?: React.ReactNode;
  descripcion?: React.ReactNode;
  acciones?: React.ReactNode;
  className?: string;
  cuerpoClassName?: string;
  children: React.ReactNode;
}) => (
  <section
    className={cn("overflow-hidden rounded-xl border bg-card", className)}
    aria-label={typeof titulo === "string" ? titulo : undefined}
  >
    {(titulo || acciones) && (
      <header className="flex flex-wrap items-start justify-between gap-3 border-b px-4 py-3">
        <div className="min-w-0">
          {titulo && <h2 className="text-base font-semibold leading-tight">{titulo}</h2>}
          {descripcion && (
            <p className="mt-1 text-sm text-muted-foreground">{descripcion}</p>
          )}
        </div>
        {acciones && <div className="flex shrink-0 items-center gap-2">{acciones}</div>}
      </header>
    )}
    <div className={cuerpoClassName}>{children}</div>
  </section>
);
