//! Ola 3 (subunidad pura): hooks sin React Query ni Supabase.
//!
//! La lógica verificable vive en [`pura`] y se prueba en cualquier target
//! (`cargo test` nativo). Los envoltorios que llaman a APIs del navegador viven
//! aquí y solo compilan para `wasm32-unknown-unknown`, que es donde corre la
//! app (ADR-005).
//!
//! `use_debounce` y `use_debounce_submit` quedan sin consumidor hasta que se
//! porten los formularios que los usan (olas 5-7); `expect` los destapa solo.
#![expect(
    dead_code,
    reason = "sin consumidor hasta los formularios de las olas 5-7"
)]

pub mod pura;

use dioxus::prelude::*;
use pura::{ancho_desde_f64, es_mobile, EstadoEnvio, MOBILE_BREAKPOINT};

// ---------------------------------------------------------------------------
// useDebounce
// ---------------------------------------------------------------------------

/// Hook de debouncing. Replica `useDebounce(value, delay)`:
/// devuelve el valor inicial de inmediato, conserva el anterior durante el
/// retraso y reinicia el temporizador con cada cambio.
///
/// El original limpia el temporizador al desmontar; aquí cada ejecución del
/// efecto cancela el futuro anterior (comportamiento documentado de Dioxus).
#[cfg(target_arch = "wasm32")]
pub fn use_debounce<T>(valor: ReadSignal<T>, delay: u32) -> Signal<T>
where
    T: Clone + PartialEq + 'static,
{
    let mut debounced = use_signal(|| (*valor.read()).clone());
    use_effect(move || {
        let nuevo = valor();
        spawn(async move {
            gloo_timers::future::TimeoutFuture::new(delay).await;
            debounced.set(nuevo);
        });
    });
    debounced
}

/// Fuera de WASM no hay temporizadores del navegador: se devuelve el valor tal
/// cual. Solo afecta a `cargo test` nativo, nunca a la app real.
#[cfg(not(target_arch = "wasm32"))]
pub fn use_debounce<T>(valor: ReadSignal<T>, _delay: u32) -> Signal<T>
where
    T: Clone + PartialEq + 'static,
{
    use_signal(|| (*valor.read()).clone())
}

// ---------------------------------------------------------------------------
// useDebounceSubmit
// ---------------------------------------------------------------------------

/// Acción que intenta un envío respetando el retraso.
pub type EnviarSubmit = std::rc::Rc<dyn Fn()>;
/// Acción que libera el estado de envío (equivalente a `reset()`).
pub type ReiniciarSubmit = std::rc::Rc<dyn Fn()>;

/// Hook equivalente a `useDebounceSubmit(options)`.
///
/// El original devuelve `{ isSubmitting, submit, reset }`; aquí se devuelve el
/// estado completo `EstadoEnvio` más las dos acciones. El `delay` por defecto
/// del original es 1000 ms.
///
/// Nota de API: `Signal::set` toma `&mut self`, y un `Rc<dyn Fn()>` no puede
/// capturar el signal de forma mutable. Como `Signal` es `Copy` y comparte el
/// mismo hueco subyacente, cada acción trabaja sobre una copia local mutable.
pub fn use_debounce_submit(delay: u64) -> (Signal<EstadoEnvio>, EnviarSubmit, ReiniciarSubmit) {
    let estado = use_signal(EstadoEnvio::default);
    #[cfg(target_arch = "wasm32")]
    let espera = delay.min(u32::MAX as u64) as u32;

    let enviar: EnviarSubmit = std::rc::Rc::new(move || {
        let mut estado = estado;
        let ahora = ahora_ms();
        // Se evalúa una sola vez: dos lecturas de `ahora` darían veredictos
        // distintos si el reloj avanza entre ellas.
        let (aceptado, nuevo) = estado.read().intentar_envio(ahora, delay);
        if aceptado {
            estado.set(nuevo);
            #[cfg(target_arch = "wasm32")]
            spawn(async move {
                gloo_timers::future::TimeoutFuture::new(espera).await;
                let liberado = estado.read().liberar();
                estado.set(liberado);
            });
        }
    });

    let reiniciar: ReiniciarSubmit = std::rc::Rc::new(move || {
        let mut estado = estado;
        estado.set(EstadoEnvio::default());
    });

    (estado, enviar, reiniciar)
}

// ---------------------------------------------------------------------------
// useIsMobile
// ---------------------------------------------------------------------------

/// Hook equivalente a `useIsMobile()`.
#[cfg(target_arch = "wasm32")]
pub fn use_is_mobile() -> bool {
    use wasm_bindgen::JsCast;

    let mut ancho = use_signal(ancho_ventana);

    use_effect(move || {
        let Some(ventana) = web_sys::window() else {
            return;
        };
        let consulta = format!("(max-width: {}px)", MOBILE_BREAKPOINT - 1);
        // `match_media` devuelve `Option`: el navegador puede no soportarla.
        let Ok(algunas) = ventana.match_media(&consulta) else {
            return;
        };
        let Some(lista) = algunas else {
            return;
        };
        let al_cambiar = wasm_bindgen::closure::Closure::wrap(Box::new(move || {
            ancho.set(ancho_ventana());
        }) as Box<dyn FnMut()>);
        let resultado =
            lista.add_listener_with_opt_callback(Some(al_cambiar.as_ref().unchecked_ref()));
        debug_assert!(
            resultado.is_ok(),
            "no se pudo registrar el listener de media query"
        );
        // El closure se mantiene vivo durante el efecto y se libera al
        // desmontar junto con el listener.
        std::mem::forget(al_cambiar);
    });

    es_mobile(ancho())
}

/// Fuera de WASM se asume escritorio.
#[cfg(not(target_arch = "wasm32"))]
pub fn use_is_mobile() -> bool {
    false
}

// ---------------------------------------------------------------------------
// Utilidades de plataforma
// ---------------------------------------------------------------------------

/// Marca de tiempo actual en ms.
#[cfg(target_arch = "wasm32")]
fn ahora_ms() -> u64 {
    js_sys::Date::now() as u64
}

#[cfg(not(target_arch = "wasm32"))]
fn ahora_ms() -> u64 {
    std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_millis() as u64)
        .unwrap_or(0)
}

/// `window.innerWidth` del original; 0 si la ventana no está disponible.
#[cfg(target_arch = "wasm32")]
fn ancho_ventana() -> u32 {
    web_sys::window()
        .and_then(|w| w.inner_width().ok())
        .and_then(|v| v.as_f64())
        .map(ancho_desde_f64)
        .unwrap_or(0)
}
