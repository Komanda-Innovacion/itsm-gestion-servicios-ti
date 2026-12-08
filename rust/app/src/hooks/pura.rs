//! Lógica pura de los hooks de la ola 3, portable a cualquier target.
//!
//! Port de:
//! - `src/hooks/useDebounce.ts` (22 LOC)
//! - `src/hooks/useDebounceSubmit.ts` (60 LOC)
//! - `src/hooks/use-mobile.tsx` (19 LOC)
//! - `src/hooks/usePaginationState.ts` (54 LOC)
//! - `src/types/pagination.ts` (16 LOC)
//!
//! ADR-006: las decisiones verificables van aquí, sin DOM ni temporizadores,
//! para que `cargo test` nativo pueda comprobarlas.
//!
//! Las constantes y funciones de paginación quedan sin consumidor hasta que se
//! porten las páginas que las usan (olas 5-7); `expect` las destapa solo.
#![expect(
    dead_code,
    reason = "consumidores llegan con las páginas de las olas 5-7"
)]

// ---------------------------------------------------------------------------
// Tipos de paginación (port de `src/types/pagination.ts`)
// ---------------------------------------------------------------------------

pub const DEFAULT_PAGE_SIZE: u32 = 20;
pub const PAGE_SIZE_OPTIONS: [u32; 4] = [10, 20, 50, 100];
pub const MAX_PAGE_SIZE: u32 = 100;

/// Equivalente a `readStoredPageSize`: acepta solo valores de la lista oficial.
pub fn leer_page_size(almacenado: Option<&str>, fallback: u32) -> u32 {
    let Some(texto) = almacenado else {
        return fallback;
    };
    let Ok(parseado) = texto.trim().parse::<u32>() else {
        return fallback;
    };
    if PAGE_SIZE_OPTIONS.contains(&parseado) {
        parseado
    } else {
        fallback
    }
}

/// Equivalente a la validación que hace el `<select>` de tamaño de página.
pub fn es_valido_page_size(tam: u32) -> bool {
    PAGE_SIZE_OPTIONS.contains(&tam)
}

// ---------------------------------------------------------------------------
// useDebounceSubmit
// ---------------------------------------------------------------------------

/// Decide si un envío procede. Equivalente a la guarda de
/// `useDebounceSubmit.submit`:
/// - bloquea si ya hay un envío en curso;
/// - bloquea si no pasó `delay` desde el último envío.
pub fn permite_envio(ahora: u64, ultimo_envio: u64, delay: u64, enviando: bool) -> bool {
    if enviando {
        return false;
    }
    ahora.saturating_sub(ultimo_envio) >= delay
}

/// Estado serializable del hook `useDebounceSubmit`.
///
/// El original usa `useState` para `isSubmitting` y dos `useRef` para el
/// temporizador y la marca de tiempo; aquí es un valor explícito, lo que además
/// permite comprobar la máquina de estados sin temporizadores.
#[derive(Clone, Copy, PartialEq, Eq, Debug, Default)]
pub struct EstadoEnvio {
    pub enviando: bool,
    pub ultimo_envio: u64,
}

impl EstadoEnvio {
    /// Aplica la transición "intentar enviar". Devuelve si se aceptó y el nuevo
    /// estado; al aceptar marca `enviando` y fija `ultimo_envio = ahora`.
    pub fn intentar_envio(self, ahora: u64, delay: u64) -> (bool, Self) {
        if !permite_envio(ahora, self.ultimo_envio, delay, self.enviando) {
            return (false, self);
        }
        (
            true,
            Self {
                enviando: true,
                ultimo_envio: ahora,
            },
        )
    }

    /// Equivalente a `reset()`: libera el indicador y descarta la marca.
    pub fn reiniciar(self) -> Self {
        Self {
            enviando: false,
            ultimo_envio: 0,
        }
    }

    /// Equivalente al `setTimeout` que libera el indicador tras el retraso.
    pub fn liberar(self) -> Self {
        Self {
            enviando: false,
            ..self
        }
    }
}

// ---------------------------------------------------------------------------
// useDebounce
// ---------------------------------------------------------------------------

/// Decide si el valor observado debe publicarse todavía. Replica la condición
/// del `useEffect` de `useDebounce`: solo hay que reprogramar el temporizador
/// cuando el valor realmente cambió (el efecto no se reejecuta si no cambia).
pub fn debe_reprogramar(anterior: &str, nuevo: &str) -> bool {
    anterior != nuevo
}

// ---------------------------------------------------------------------------
// useIsMobile
// ---------------------------------------------------------------------------

pub const MOBILE_BREAKPOINT: u32 = 768;

/// Equivalente a `window.innerWidth < MOBILE_BREAKPOINT`.
pub fn es_mobile(ancho: u32) -> bool {
    ancho < MOBILE_BREAKPOINT
}

/// Equivalente a `window.innerWidth` del original, redondeado a entero.
pub fn ancho_desde_f64(ancho: f64) -> u32 {
    if ancho.is_finite() || ancho.is_nan() {
        ancho as u32
    } else {
        0
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    // --- paginación --------------------------------------------------------

    #[test]
    fn page_size_por_defecto_si_no_hay_almacenado() {
        assert_eq!(leer_page_size(None, DEFAULT_PAGE_SIZE), 20);
    }

    #[test]
    fn page_size_acepta_valores_de_la_lista() {
        assert_eq!(leer_page_size(Some("50"), DEFAULT_PAGE_SIZE), 50);
        assert_eq!(leer_page_size(Some("10"), DEFAULT_PAGE_SIZE), 10);
    }

    #[test]
    fn page_size_rechaza_valores_fuera_de_lista() {
        assert_eq!(leer_page_size(Some("25"), DEFAULT_PAGE_SIZE), 20);
        assert_eq!(leer_page_size(Some("999"), DEFAULT_PAGE_SIZE), 20);
    }

    #[test]
    fn page_size_rechaza_texto_invalido() {
        assert_eq!(leer_page_size(Some("abc"), DEFAULT_PAGE_SIZE), 20);
        assert_eq!(leer_page_size(Some(""), DEFAULT_PAGE_SIZE), 20);
    }

    #[test]
    fn page_size_recorta_espacios() {
        assert_eq!(leer_page_size(Some("  20  "), DEFAULT_PAGE_SIZE), 20);
    }

    #[test]
    fn validador_de_tamano() {
        assert!(es_valido_page_size(20));
        assert!(!es_valido_page_size(25));
    }

    #[test]
    fn constantes_coinciden_con_el_original() {
        assert_eq!(DEFAULT_PAGE_SIZE, 20);
        assert_eq!(MAX_PAGE_SIZE, 100);
        assert_eq!(PAGE_SIZE_OPTIONS, [10, 20, 50, 100]);
    }

    // --- umbral móvil ------------------------------------------------------

    #[test]
    fn umbral_mobile_coincide_con_el_original() {
        assert_eq!(MOBILE_BREAKPOINT, 768);
        assert!(es_mobile(767));
        assert!(!es_mobile(768));
    }

    #[test]
    fn ancho_nan_o_infinito_cae_a_cero() {
        assert_eq!(ancho_desde_f64(f64::NAN), 0);
        assert_eq!(ancho_desde_f64(f64::INFINITY), 0);
        assert_eq!(ancho_desde_f64(1024.7), 1024);
    }

    // --- debounce submit ---------------------------------------------------

    #[test]
    fn primer_envio_procede() {
        let (aceptado, estado) = EstadoEnvio::default().intentar_envio(1000, 1000);
        assert!(aceptado);
        assert!(estado.enviando);
        assert_eq!(estado.ultimo_envio, 1000);
    }

    #[test]
    fn bloquea_mientras_haya_envio_en_curso() {
        let (aceptado, _) = EstadoEnvio {
            enviando: true,
            ultimo_envio: 0,
        }
        .intentar_envio(5000, 1000);
        assert!(!aceptado);
    }

    #[test]
    fn bloquea_dentro_de_la_ventana_de_retraso() {
        let base = EstadoEnvio::default().intentar_envio(1000, 1000).1;
        let (aceptado, _) = base.liberar().intentar_envio(1500, 1000);
        assert!(!aceptado);
    }

    #[test]
    fn permite_al_cumplirse_el_retraso() {
        let base = EstadoEnvio::default().intentar_envio(1000, 1000).1;
        let (aceptado, estado) = base.liberar().intentar_envio(2000, 1000);
        assert!(aceptado);
        assert_eq!(estado.ultimo_envio, 2000);
    }

    #[test]
    fn retraso_cero_permite_siempre_que_no_haya_envio() {
        assert!(permite_envio(0, 0, 0, false));
        let (aceptado, _) = EstadoEnvio::default().intentar_envio(0, 0);
        assert!(aceptado);
    }

    #[test]
    fn reiniciar_libera_y_descarta_marca() {
        let ocupado = EstadoEnvio {
            enviando: true,
            ultimo_envio: 900,
        };
        assert_eq!(ocupado.reiniciar(), EstadoEnvio::default());
    }

    #[test]
    fn liberar_mantiene_la_marca_de_tiempo() {
        let ocupado = EstadoEnvio {
            enviando: true,
            ultimo_envio: 900,
        };
        assert_eq!(
            ocupado.liberar(),
            EstadoEnvio {
                enviando: false,
                ultimo_envio: 900,
            }
        );
    }

    // --- debounce ----------------------------------------------------------

    #[test]
    fn reprograma_solo_cuando_cambia_el_valor() {
        assert!(debe_reprogramar("inicial", "cambiado"));
        assert!(!debe_reprogramar("mismo", "mismo"));
    }
}
