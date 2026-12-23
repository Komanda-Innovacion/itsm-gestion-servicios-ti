//! Utilidades de estilo, port de `src/lib/utils.ts`.
//!
//! El original es `twMerge(clsx(inputs))`: `clsx` concatena valores condicionales
//! y `tailwind-merge` resuelve conflictos entre utilidades de Tailwind.
//!
//! En Rust no hace falta `tailwind-merge` para el build del CSS: la CLI de
//! Tailwind ya resuelve los conflictos por orden de aparición en el CSS final, y
//! nuestras utilidades siguen el mismo orden que el original. Lo que sí se
//! conserva es la semántica: los valores `None`/vacíos no aportan nada y las
//! clases se unen con un espacio.

/// Equivalente a `cn(...inputs)`: une clases ignorando nulos y vacíos.
pub fn cn(clases: &[&str]) -> String {
    clases
        .iter()
        .map(|c| c.trim())
        .filter(|c| !c.is_empty())
        .collect::<Vec<_>>()
        .join(" ")
}

/// Equivalente a `cva(base, variants)`: une la clase base con las variantes
/// elegidas. `class-variance-authority` compone objetos de variantes; aquí cada
/// variante es una cadena ya resuelta por quien la llama, lo que además permite
/// verificarlas con tests sin DOM (ADR-006).
pub fn cva(base: &str, variantes: &[&str]) -> String {
    let mut todas = vec![base];
    todas.extend(variantes.iter().copied());
    cn(&todas)
}

#[cfg(test)]
mod tests {
    use super::{cn, cva};

    #[test]
    fn ignora_vacios_y_nulos() {
        assert_eq!(cn(&["text-sm", "", "  "]), "text-sm");
    }

    #[test]
    fn une_con_un_espacio() {
        assert_eq!(cn(&["flex", "items-center"]), "flex items-center");
    }

    #[test]
    fn recorta_espacios_de_cada_valor() {
        assert_eq!(cn(&["  flex  ", " items-center "]), "flex items-center");
    }

    #[test]
    fn lista_vacia_devuelve_cadena_vacia() {
        assert_eq!(cn(&[]), "");
    }

    #[test]
    fn cva_une_base_y_variantes() {
        assert_eq!(cva("flex", &["bg-primary", "h-11"]), "flex bg-primary h-11");
    }

    #[test]
    fn cva_ignora_variantes_vacias() {
        assert_eq!(cva("flex", &["", "bg-primary", ""]), "flex bg-primary");
    }

    #[test]
    fn cva_sin_variantes_devuelve_la_base() {
        assert_eq!(cva("inline-flex", &[]), "inline-flex");
    }

    #[test]
    fn sin_numeros_ni_arrays_anidados_como_clsx() {
        // `cn` aquí acepta solo cadenas: `clsx` admite además objetos y arrays,
        // que en Rust se modelan antes de llamarla. Se documenta como diferencia.
        assert_eq!(cn(&["font-bold", "underline"]), "font-bold underline");
    }
}
