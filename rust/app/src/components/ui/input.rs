//! Port de `src/components/ui/input.tsx`.
//!
//! ADR-006: se conservan clases base y el atributo `type`. El original usa
//! `forwardRef`, que en Dioxus no aplica: el nodo del DOM se obtiene con `use_ref`
//! si algún llamador lo necesita, y la gran mayoría de usos solo pasan props
//! estándar de `<input>`.

use dioxus::prelude::*;

/// Clases base del original.
pub const CLASES_BASE: &str = "flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-base ring-offset-background file:border-0 file:bg-transparent file:text-sm file:font-medium file:text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 md:text-sm";

/// Equivalente a `cn(CLASES_BASE, className)`.
pub fn clases_input(clase: &str) -> String {
    crate::util::utils::cn(&[CLASES_BASE, clase])
}

#[component]
pub fn Input(
    #[props(default)] tipo: String,
    #[props(default)] clase: String,
    #[props(default)] valor: String,
    #[props(default)] marcador: String,
    #[props(default)] deshabilitado: bool,
    oninput: Option<EventHandler<FormEvent>>,
) -> Element {
    let clases = clases_input(&clase);
    let al_escribir = move |evento: FormEvent| {
        if let Some(manejador) = &oninput {
            manejador.call(evento);
        }
    };

    rsx! {
        input {
            class: clases,
            r#type: tipo,
            value: valor,
            placeholder: marcador,
            disabled: deshabilitado,
            oninput: al_escribir,
        }
    }
}

#[cfg(test)]
mod tests {
    use super::clases_input;

    const BASE: &str = super::CLASES_BASE;

    #[test]
    fn incluye_las_clases_base() {
        let clases = clases_input("");
        assert!(clases.starts_with(BASE));
    }

    #[test]
    fn la_clase_propia_se_anade() {
        assert_eq!(clases_input("ancho-max"), format!("{BASE} ancho-max"));
    }

    #[test]
    fn sin_clase_propia_no_deja_espacio_final() {
        assert!(!clases_input("").ends_with(' '));
    }
}
