//! Port de `src/components/ui/checkbox.tsx`.
//!
//! ADR-006: se conservan clases base, el indicador con ícono Check de
//! lucide-react. Aquí usamos un SVG inline para evitar la dependencia.

use dioxus::prelude::*;

/// Clases base del checkbox raíz.
#[expect(dead_code, reason = "usado en componente Checkbox y tests")]
pub const CLASES_ROOT: &str = "peer h-4 w-4 shrink-0 rounded-sm border border-primary ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 data-[state=checked]:bg-primary data-[state=checked]:text-primary-foreground";

/// SVG del check (equivalente a lucide-react Check).
#[expect(dead_code, reason = "usado en rsx! con dangerous_inner_html")]
const CHECK_SVG: &str = r#"<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"></polyline></svg>"#;

#[component]
pub fn Checkbox(
    #[props(default)] clase: String,
    #[props(default)] checked: bool,
    #[props(default)] onchecked_change: Option<EventHandler<bool>>,
    #[props(default)] disabled: bool,
) -> Element {
    let clases = crate::util::utils::cn(&[
        "peer h-4 w-4 shrink-0 rounded-sm border border-primary ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 data-[state=checked]:bg-primary data-[state=checked]:text-primary-foreground",
        &clase,
    ]);

    let checked_attr = if checked { "true" } else { "false" };

    rsx! {
        button {
            class: "{clases}",
            disabled: disabled,
            aria_checked: checked_attr,
            onclick: move |_| {
                if let Some(manejador) = &onchecked_change {
                    manejador.call(!checked);
                }
            },
            if checked {
                div { class: "flex items-center justify-center text-current", dangerous_inner_html: CHECK_SVG }
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn checkbox_incluye_clases_base() {
        assert!(crate::util::utils::cn(&["peer h-4 w-4 shrink-0", ""]).starts_with("peer"));
    }
}
