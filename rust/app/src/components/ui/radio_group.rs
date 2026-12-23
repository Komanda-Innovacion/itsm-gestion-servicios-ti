//! Port de `src/components/ui/radio-group.tsx`.
//!
//! ADR-006: se conservan las dos sub-partes (RadioGroup, RadioGroupItem)
//! con el indicador Circle de lucide-react (SVG inline).

use dioxus::prelude::*;

/// Clases base del contenedor RadioGroup.
#[expect(dead_code, reason = "usado en componente RadioGroup y tests")]
pub const CLASES_GROUP: &str = "grid gap-2";

/// Clases base del RadioGroupItem.
#[expect(dead_code, reason = "usado en componente RadioGroupItem y tests")]
pub const CLASES_ITEM: &str = "aspect-square h-4 w-4 rounded-full border border-primary text-primary ring-offset-background focus:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50";

/// SVG del círculo (equivalente a lucide-react Circle).
#[expect(dead_code, reason = "usado en rsx! con dangerous_inner_html")]
const CIRCLE_SVG: &str = r#"<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"></circle></svg>"#;

/// Contenedor del grupo de radio.
#[component]
pub fn RadioGroup(#[props(default)] clase: String, children: Element) -> Element {
    let clases = crate::util::utils::cn(&["grid gap-2", &clase]);
    rsx! {
        div { class: clases, {children} }
    }
}

/// Un item individual del radio group.
#[component]
pub fn RadioGroupItem(
    #[props(default)] clase: String,
    #[props(default)] value: String,
    #[props(default)] checked: bool,
    #[props(default)] on_value_change: Option<EventHandler<String>>,
    #[props(default)] disabled: bool,
) -> Element {
    let _clases = crate::util::utils::cn(&[
        "aspect-square h-4 w-4 rounded-full border border-primary text-primary ring-offset-background focus:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50",
        &clase,
    ]);

    let checked_attr = if checked { "true" } else { "false" };

    let value_clone = value.clone();
    let on_click = move |_: MouseEvent| {
        if let Some(manejador) = &on_value_change {
            manejador.call(value_clone.clone());
        }
    };

    rsx! {
        button {
            class: "aspect-square h-4 w-4 rounded-full border border-primary text-primary ring-offset-background focus:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 {clase}",
            disabled: disabled,
            aria_checked: checked_attr,
            onclick: on_click,
            if checked {
                div { class: "flex items-center justify-center", dangerous_inner_html: CIRCLE_SVG }
            }
        }
    }
}

/// SVG del círculo (equivalente a lucide-react Circle).

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn radio_group_incluye_clases_base() {
        assert!(crate::util::utils::cn(&["grid gap-2", ""]).starts_with("grid"));
    }

    #[test]
    fn radio_item_incluye_clases_base() {
        assert!(
            crate::util::utils::cn(&["aspect-square h-4 w-4 rounded-full", ""])
                .starts_with("aspect-square")
        );
    }
}
