//! Port de `src/components/ui/table.tsx`.
//!
//! ADR-006: se conservan todas las sub-partes (Header, Body, Footer, Row,
//! Head, Cell, Caption) y sus clases. La estructura semántica HTML de tabla
//! se mantiene (`table`, `thead`, `tbody`, `tfoot`, `tr`, `th`, `td`, `caption`).
//!
//! Diferencia: el original envuelve la tabla en un `div` con `overflow-auto`.
//! Aquí se hace igual para preservar el scroll horizontal en tablas anchas.

use dioxus::prelude::*;

/// Clases del contenedor wrapper.
#[allow(dead_code, reason = "usado en componente TableWrapper y tests")]
pub const CLASES_WRAPPER: &str = "relative w-full overflow-auto";

/// Clases base de la tabla.
#[allow(dead_code, reason = "usado en componente Table y tests")]
pub const CLASES_TABLA: &str = "w-full caption-bottom text-sm";

/// Clases de TableHeader.
#[allow(dead_code, reason = "usado en componente TableHeader y tests")]
pub const CLASES_HEADER: &str = "[&_tr]:border-b";

/// Clases de TableBody.
#[allow(dead_code, reason = "usado en componente TableBody y tests")]
pub const CLASES_BODY: &str = "[&_tr:last-child]:border-0";

/// Clases de TableFooter.
#[allow(dead_code, reason = "usado en componente TableFooter y tests")]
pub const CLASES_FOOTER: &str = "border-t bg-muted/50 font-medium [&>tr]:last:border-b-0";

/// Clases de TableRow.
#[allow(dead_code, reason = "usado en componente TableRow y tests")]
pub const CLASES_ROW: &str =
    "border-b transition-colors hover:bg-muted/50 data-[state=selected]:bg-muted";

/// Clases de TableHead.
#[allow(dead_code, reason = "usado en componente TableHead y tests")]
pub const CLASES_HEAD: &str = "h-12 px-4 text-left align-middle font-medium text-muted-foreground [&:has([role=checkbox])]:pr-0";

/// Clases de TableCell.
#[allow(dead_code, reason = "usado en componente TableCell y tests")]
pub const CLASES_CELL: &str = "p-4 align-middle [&:has([role=checkbox])]:pr-0";

/// Clases de TableCaption.
#[allow(dead_code, reason = "usado en componente TableCaption y tests")]
pub const CLASES_CAPTION: &str = "mt-4 text-sm text-muted-foreground";

/// Wrapper con scroll horizontal automático.
#[component]
pub fn TableWrapper(#[props(default)] clase: String, children: Element) -> Element {
    let clases = crate::util::utils::cn(&[CLASES_WRAPPER, &clase]);
    rsx! {
        div { class: clases, {children} }
    }
}

/// Tabla principal.
#[component]
pub fn Table(#[props(default)] clase: String, children: Element) -> Element {
    let clases = crate::util::utils::cn(&[CLASES_TABLA, &clase]);
    rsx! {
        TableWrapper {
            table { class: clases, {children} }
        }
    }
}

/// Thead.
#[component]
pub fn TableHeader(#[props(default)] clase: String, children: Element) -> Element {
    let clases = crate::util::utils::cn(&[CLASES_HEADER, &clase]);
    rsx! {
        thead { class: clases, {children} }
    }
}

/// Tbody.
#[component]
pub fn TableBody(#[props(default)] clase: String, children: Element) -> Element {
    let clases = crate::util::utils::cn(&[CLASES_BODY, &clase]);
    rsx! {
        tbody { class: clases, {children} }
    }
}

/// Tfoot.
#[component]
pub fn TableFooter(#[props(default)] clase: String, children: Element) -> Element {
    let clases = crate::util::utils::cn(&[CLASES_FOOTER, &clase]);
    rsx! {
        tfoot { class: clases, {children} }
    }
}

/// tr.
#[component]
pub fn TableRow(#[props(default)] clase: String, children: Element) -> Element {
    let clases = crate::util::utils::cn(&[CLASES_ROW, &clase]);
    rsx! {
        tr { class: clases, {children} }
    }
}

/// th.
#[component]
pub fn TableHead(#[props(default)] clase: String, children: Element) -> Element {
    let clases = crate::util::utils::cn(&[CLASES_HEAD, &clase]);
    rsx! {
        th { class: clases, {children} }
    }
}

/// td.
#[component]
pub fn TableCell(#[props(default)] clase: String, children: Element) -> Element {
    let clases = crate::util::utils::cn(&[CLASES_CELL, &clase]);
    rsx! {
        td { class: clases, {children} }
    }
}

/// caption.
#[component]
pub fn TableCaption(#[props(default)] clase: String, children: Element) -> Element {
    let clases = crate::util::utils::cn(&[CLASES_CAPTION, &clase]);
    rsx! {
        caption { class: clases, {children} }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn tabla_incluye_clases_base() {
        assert!(crate::util::utils::cn(&[CLASES_TABLA, ""]).starts_with(CLASES_TABLA));
    }

    #[test]
    fn wrapper_incluye_clases_base() {
        assert!(crate::util::utils::cn(&[CLASES_WRAPPER, ""]).starts_with(CLASES_WRAPPER));
    }

    #[test]
    fn header_incluye_clases_base() {
        assert!(crate::util::utils::cn(&[CLASES_HEADER, ""]).starts_with(CLASES_HEADER));
    }

    #[test]
    fn body_incluye_clases_base() {
        assert!(crate::util::utils::cn(&[CLASES_BODY, ""]).starts_with(CLASES_BODY));
    }

    #[test]
    fn footer_incluye_clases_base() {
        assert!(crate::util::utils::cn(&[CLASES_FOOTER, ""]).starts_with(CLASES_FOOTER));
    }

    #[test]
    fn row_incluye_clases_base() {
        assert!(crate::util::utils::cn(&[CLASES_ROW, ""]).starts_with(CLASES_ROW));
    }

    #[test]
    fn head_incluye_clases_base() {
        assert!(crate::util::utils::cn(&[CLASES_HEAD, ""]).starts_with(CLASES_HEAD));
    }

    #[test]
    fn cell_incluye_clases_base() {
        assert!(crate::util::utils::cn(&[CLASES_CELL, ""]).starts_with(CLASES_CELL));
    }

    #[test]
    fn caption_incluye_clases_base() {
        assert!(crate::util::utils::cn(&[CLASES_CAPTION, ""]).starts_with(CLASES_CAPTION));
    }

    #[test]
    fn clase_propia_se_anade() {
        assert!(crate::util::utils::cn(&[CLASES_TABLA, "mi-clase"]).ends_with("mi-clase"));
    }
}
