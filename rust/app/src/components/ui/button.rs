//! Port de `src/components/ui/button.tsx`.
//!
//! ADR-006: se conservan clases base, variantes y tamaños. Dos diferencias
//! documentadas:
//! - `asChild` (Radix `Slot`) no existe en Dioxus: para renderizar el botón como
//!   otro elemento se usa el componente `<ButtonLink>` de `label`/`a` equivalente
//!   o se pasa el `<a>` como hijo.
//! - `buttonVariants` se exporta como `clases_boton`, función pura verificable.

use dioxus::prelude::*;

/// Clases base del original (`buttonVariants`).
pub const CLASES_BASE: &str = "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-md text-sm font-medium ring-offset-background transition-[color,background-color,transform] duration-150 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 active:scale-[0.97] [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0";

#[derive(Clone, Copy, PartialEq, Eq, Debug, Default)]
pub enum VarianteBoton {
    #[default]
    Default,
    Destructive,
    Outline,
    Secondary,
    Ghost,
    Link,
}

impl VarianteBoton {
    /// Clases de la variante, igual que el `cva` del original.
    pub fn clases(self) -> &'static str {
        match self {
            VarianteBoton::Default => "bg-primary text-primary-foreground hover:enabled:bg-primary/90",
            VarianteBoton::Destructive => {
                "bg-destructive text-destructive-foreground hover:enabled:bg-destructive/90"
            }
            VarianteBoton::Outline => {
                "border border-input bg-background hover:enabled:bg-accent hover:enabled:text-accent-foreground"
            }
            VarianteBoton::Secondary => {
                "bg-secondary text-secondary-foreground hover:enabled:bg-secondary/80"
            }
            VarianteBoton::Ghost => "hover:enabled:bg-accent hover:enabled:text-accent-foreground",
            VarianteBoton::Link => "text-primary underline-offset-4 hover:enabled:underline",
        }
    }
}

#[derive(Clone, Copy, PartialEq, Eq, Debug, Default)]
pub enum TamBoton {
    #[default]
    Default,
    Sm,
    Lg,
    Icon,
}

impl TamBoton {
    /// Clases del tamaño, igual que el `cva` del original.
    pub fn clases(self) -> &'static str {
        match self {
            TamBoton::Default => "h-11 min-w-[44px] px-4 py-2",
            TamBoton::Sm => "h-9 min-w-[36px] rounded-md px-3",
            TamBoton::Lg => "h-12 min-w-[48px] rounded-md px-8",
            TamBoton::Icon => "h-11 w-11 min-w-[44px]",
        }
    }
}

/// Equivalente a `buttonVariants({ variant, size, className })`.
pub fn clases_boton(variante: VarianteBoton, tam: TamBoton, clase: &str) -> String {
    crate::util::utils::cva(CLASES_BASE, &[variante.clases(), tam.clases(), clase])
}

#[component]
pub fn Button(
    #[props(default)] variante: VarianteBoton,
    #[props(default)] tam: TamBoton,
    #[props(default)] clase: String,
    #[props(default)] deshabilitado: bool,
    #[props(default)] tipo: String,
    onclick: Option<EventHandler<Event<MouseData>>>,
    children: Element,
) -> Element {
    let clases = clases_boton(variante, tam, &clase);

    rsx! {
        button {
            class: clases,
            r#type: tipo,
            disabled: deshabilitado,
            onclick: move |evento| {
                if let Some(manejador) = &onclick {
                    manejador.call(evento);
                }
            },
            {children}
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn variante_por_defecto_es_default() {
        assert_eq!(VarianteBoton::default(), VarianteBoton::Default);
        assert_eq!(TamBoton::default(), TamBoton::Default);
    }

    #[test]
    fn clases_base_se_incluyen_siempre() {
        let clases = clases_boton(VarianteBoton::Default, TamBoton::Default, "");
        assert!(clases.starts_with(CLASES_BASE), "debe empezar por la base");
    }

    #[test]
    fn variantes_del_original() {
        let casos = [
            (VarianteBoton::Default, "bg-primary text-primary-foreground"),
            (
                VarianteBoton::Destructive,
                "bg-destructive text-destructive-foreground",
            ),
            (VarianteBoton::Outline, "border border-input bg-background"),
            (
                VarianteBoton::Secondary,
                "bg-secondary text-secondary-foreground",
            ),
            (VarianteBoton::Ghost, "hover:enabled:bg-accent"),
            (VarianteBoton::Link, "text-primary underline-offset-4"),
        ];
        for (variante, esperada) in casos {
            let clases = clases_boton(variante, TamBoton::Default, "");
            assert!(
                clases.contains(esperada),
                "la variante {variante:?} debe contener '{esperada}': {clases}"
            );
        }
    }

    #[test]
    fn tamanos_del_original() {
        let casos = [
            (TamBoton::Default, "h-11 min-w-[44px] px-4 py-2"),
            (TamBoton::Sm, "h-9 min-w-[36px] rounded-md px-3"),
            (TamBoton::Lg, "h-12 min-w-[48px] rounded-md px-8"),
            (TamBoton::Icon, "h-11 w-11 min-w-[44px]"),
        ];
        for (tam, esperada) in casos {
            let clases = clases_boton(VarianteBoton::Default, tam, "");
            assert!(
                clases.contains(esperada),
                "el tamaño {tam:?} debe contener '{esperada}': {clases}"
            );
        }
    }

    #[test]
    fn clase_propia_se_anade_al_final() {
        let clases = clases_boton(VarianteBoton::Default, TamBoton::Default, "mi-clase");
        assert!(clases.ends_with("mi-clase"), "la clase propia va al final");
    }

    #[test]
    fn combinaciones_son_estables() {
        assert_eq!(
            clases_boton(VarianteBoton::Outline, TamBoton::Sm, ""),
            clases_boton(VarianteBoton::Outline, TamBoton::Sm, ""),
        );
    }
}
