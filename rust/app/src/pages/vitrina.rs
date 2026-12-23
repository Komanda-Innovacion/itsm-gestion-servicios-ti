//! Vitrina de primitivas de la ola 4 (ADR-006).
//!
//! No es una pantalla de producto: existe para que `Button`, `Input`, `Badge` y
//! `Label` tengan consumidor real y puedan verificarse en el DOM todas sus
//! variantes y tamaños. El equivalente en el proyecto original es Storybook
//! (`.stories.tsx`), que se conserva como referencia.

use crate::components::ui::{
    badge::{Badge, VarianteBadge},
    button::{Button, TamBoton, VarianteBoton},
    input::Input,
    label::Label,
};
use dioxus::prelude::*;

/// Todas las combinaciones variante x tamaño que debe mostrar la vitrina.
const COMBINACIONES: [(VarianteBoton, TamBoton); 8] = [
    (VarianteBoton::Default, TamBoton::Default),
    (VarianteBoton::Destructive, TamBoton::Default),
    (VarianteBoton::Outline, TamBoton::Default),
    (VarianteBoton::Secondary, TamBoton::Default),
    (VarianteBoton::Ghost, TamBoton::Default),
    (VarianteBoton::Link, TamBoton::Default),
    (VarianteBoton::Default, TamBoton::Sm),
    (VarianteBoton::Default, TamBoton::Lg),
];

#[component]
pub fn Vitrina() -> Element {
    rsx! {
        main { class: "min-h-screen bg-gray-100 p-8 flex flex-col gap-8",
            h1 { class: "text-2xl font-bold", "Vitrina de primitivas (ola 4)" }

            section { class: "flex flex-col gap-3",
                h2 { class: "text-lg font-semibold", "Botones" }
                div { class: "flex flex-wrap items-center gap-3",
                    for (variante, tam) in COMBINACIONES {
                        Button {
                            key: "{variante:?}-{tam:?}",
                            variante: variante,
                            tam: tam,
                            "{variante:?} / {tam:?}"
                        }
                    }
                    Button {
                        variante: VarianteBoton::Default,
                        tam: TamBoton::Icon,
                        deshabilitado: true,
                        "X"
                    }
                }
            }

            section { class: "flex flex-col gap-3",
                h2 { class: "text-lg font-semibold", "Badges" }
                div { class: "flex flex-wrap items-center gap-3",
                    for variante in [VarianteBadge::Default, VarianteBadge::Secondary, VarianteBadge::Destructive, VarianteBadge::Outline] {
                        Badge { key: "{variante:?}", variante: variante, "{variante:?}" }
                    }
                }
            }

            section { class: "flex flex-col gap-3 max-w-sm",
                h2 { class: "text-lg font-semibold", "Formulario" }
                Label { "Correo electrónico" }
                Input { marcador: "nombre@dominio.mx" }
            }
        }
    }
}
