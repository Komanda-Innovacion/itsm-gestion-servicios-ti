//! JS bindings for `src/types/quiz.ts`: generated from the signatures in `port.rs` by rust-anything.
//! Regenerate with `rust-anything refresh` after changing them.

use napi_derive::napi;

pub mod port;
pub mod wire;

#[allow(unused_imports)]
use serde_json::Value;

/// Batches allocate on all cores at once; mimalloc keeps that from serializing.
#[global_allocator]
static GLOBAL: mimalloc::MiMalloc = mimalloc::MiMalloc;

fn panic_message(payload: &(dyn std::any::Any + Send)) -> String {
    payload
        .downcast_ref::<&str>()
        .map(|s| (*s).to_string())
        .or_else(|| payload.downcast_ref::<String>().cloned())
        .unwrap_or_else(|| "unknown panic".into())
}

#[allow(dead_code)]
fn run<T>(f: impl FnOnce() -> Result<T, String>) -> napi::Result<T> {
    match std::panic::catch_unwind(std::panic::AssertUnwindSafe(f)) {
        Ok(result) => result.map_err(napi::Error::from_reason),
        Err(payload) => Err(napi::Error::from_reason(format!(
            "Rust panic: {}",
            panic_message(&*payload)
        ))),
    }
}

/// `computeEarnedPoints`.
#[napi(js_name = "computeEarnedPoints")]
pub fn compute_earned_points(
    question_points: f64,
    response_ms: f64,
    limit_ms: f64,
) -> napi::Result<f64> {
    run(move || {
        let out = port::compute_earned_points(question_points, response_ms, limit_ms)?;
        Ok(out)
    })
}

/// The items of `ComputeEarnedPointsBatch` as the port takes them; the port runs per item. Define
/// `pub struct ComputeEarnedPointsIndex` in `port.rs` (with `new` and `run`) to prepare items once.
pub struct ComputeEarnedPointsDefaultIndex {
    items: Vec<f64>,
}

impl ComputeEarnedPointsDefaultIndex {
    pub fn new(items: Vec<f64>) -> Self {
        Self { items }
    }

    pub fn run(&self, question_points: f64, limit_ms: f64) -> Result<Vec<f64>, String> {
        use rayon::prelude::*;
        self.items
            .par_iter()
            .map(|item| port::compute_earned_points(question_points, *item, limit_ms))
            .collect::<Vec<_>>()
            .into_iter()
            .collect()
    }
}

/// `computeEarnedPoints` over many `responseMs` values kept in Rust: `run` maps them all in one call, on all cores;
/// `rank` returns the indexes of results >= `min`, best first.
#[napi(js_name = "ComputeEarnedPointsBatch")]
pub struct ComputeEarnedPointsBatch {
    inner: ComputeEarnedPointsDefaultIndex,
}

#[napi]
impl ComputeEarnedPointsBatch {
    #[napi(constructor)]
    pub fn new(items: Vec<f64>) -> Self {
        Self {
            inner: ComputeEarnedPointsDefaultIndex::new(items),
        }
    }

    /// `new` for items sent as one `Float64Array`.
    #[napi(factory, js_name = "fromFloat64")]
    pub fn from_float64(items: napi::bindgen_prelude::Float64Array) -> Self {
        Self {
            inner: ComputeEarnedPointsDefaultIndex::new(items.to_vec()),
        }
    }

    /// The result for every item, in order.
    #[napi]
    pub fn run(
        &self,
        question_points: f64,
        limit_ms: f64,
    ) -> napi::Result<napi::bindgen_prelude::Float64Array> {
        let out = run(|| self.inner.run(question_points, limit_ms))?;
        Ok(napi::bindgen_prelude::Float64Array::new(out))
    }

    /// Indexes of the items whose result is at least `min`, highest result first.
    #[napi]
    pub fn rank(
        &self,
        question_points: f64,
        limit_ms: f64,
        min: f64,
    ) -> napi::Result<napi::bindgen_prelude::Uint32Array> {
        let out = run(|| self.inner.run(question_points, limit_ms))?;
        let mut hits: Vec<(f64, u32)> = out
            .into_iter()
            .enumerate()
            .map(|(i, r)| (r, u32::try_from(i).unwrap_or(u32::MAX)))
            .filter(|(r, _)| *r >= min)
            .collect();
        // Stable: equal results keep the items' order, as JS `sort` and Python `sorted` do.
        hits.sort_by(|a, b| b.0.total_cmp(&a.0));
        let order: Vec<u32> = hits.into_iter().map(|(_, i)| i).collect();
        Ok(napi::bindgen_prelude::Uint32Array::new(order))
    }
}

// ---- the binary wire ------------------------------------------------------------------------

type WireBuffers = (
    napi::bindgen_prelude::Uint8Array,
    napi::bindgen_prelude::Uint8Array,
    napi::bindgen_prelude::Uint32Array,
);

thread_local! {
    static WIRE: std::cell::RefCell<Option<WireBuffers>> = const { std::cell::RefCell::new(None) };
    static PENDING: std::cell::RefCell<Vec<u8>> = const { std::cell::RefCell::new(Vec::new()) };
    static SCRATCH: std::cell::RefCell<Vec<u8>> = const { std::cell::RefCell::new(Vec::new()) };
}

/// Registers the argument, result and argument-length buffers `index.cjs` uses.
#[napi(js_name = "rustAnythingWireInit")]
pub fn rust_anything_wire_init(
    input: napi::bindgen_prelude::Uint8Array,
    output: napi::bindgen_prelude::Uint8Array,
    mut len: napi::bindgen_prelude::Uint32Array,
) {
    WIRE.with(|w| {
        let mut w = w.borrow_mut();
        if let Some((_, _, old)) = w.as_mut() {
            // SAFETY: the call is synchronous; JS does not touch `wLen` until it returns.
            let old = unsafe { old.as_mut() };
            if let Some(owner) = old.get_mut(1) {
                *owner = 0;
            }
        }
        // SAFETY: the call is synchronous; JS does not touch `wLen` until it returns.
        if let Some(owner) = unsafe { len.as_mut() }.get_mut(1) {
            *owner = 1;
        }
        *w = Some((input, output, len));
    });
}

/// Copies a result that did not fit into the (now larger) result buffer.
#[napi(js_name = "rustAnythingWireFlush")]
pub fn rust_anything_wire_flush() -> f64 {
    let bytes = PENDING.with(|p| std::mem::take(&mut *p.borrow_mut()));
    WIRE.with(|w| {
        let mut w = w.borrow_mut();
        let Some((_, output, _)) = w.as_mut() else {
            return -1.0;
        };
        // SAFETY: the call is synchronous; JS does not touch `output` until it returns.
        let out = unsafe { output.as_mut() };
        let n = bytes.len().min(out.len());
        out[..n].copy_from_slice(&bytes[..n]);
        n as f64
    })
}

/// Reads the argument bytes (`wLen[0]` of them), runs `f`, and writes its result; a negative
/// return is the size of a result that did not fit, kept for `rustAnythingWireFlush`.
fn wire_io(
    f: impl FnOnce(&mut wire::Reader, &mut wire::Writer) -> Result<(), String>,
) -> napi::Result<f64> {
    WIRE.with(|cell| {
        let mut guard = cell.borrow_mut();
        let Some((input, output, len)) = guard.as_mut() else {
            return Err(napi::Error::from_reason(
                "rust-anything: the wire buffers are not registered",
            ));
        };
        let len = (len.first().copied().unwrap_or(0) as usize).min(input.len());
        let mut w = wire::Writer(SCRATCH.with(|s| std::mem::take(&mut *s.borrow_mut())));
        w.0.clear();
        let result = run(|| f(&mut wire::Reader::new(&input[..len]), &mut w));
        let keep = |w: wire::Writer| SCRATCH.with(|s| *s.borrow_mut() = w.0);
        match result {
            // A result of another shape than the TS type: JS runs the call through JSON.
            Err(e) if e.reason.starts_with(wire::MISMATCH) => {
                keep(w);
                return Ok(f64::NAN);
            }
            Err(e) => {
                keep(w);
                let mut m = wire::Writer::default();
                m.string16(&e.reason);
                // SAFETY: the call is synchronous; JS does not touch `output` until it returns.
                let out = unsafe { output.as_mut() };
                if m.0.len() > out.len() {
                    return Err(e);
                }
                out[..m.0.len()].copy_from_slice(&m.0);
                return Ok(f64::INFINITY);
            }
            Ok(()) => {}
        }
        // SAFETY: the call is synchronous; JS does not touch `output` until it returns.
        let out = unsafe { output.as_mut() };
        let n = w.0.len();
        if n > out.len() {
            PENDING.with(|p| *p.borrow_mut() = w.0);
            return Ok(-(n as f64));
        }
        out[..n].copy_from_slice(&w.0);
        keep(w);
        Ok(n as f64)
    })
}

/// `computeEarnedPoints` over the binary wire.
#[napi(js_name = "computeEarnedPointsWire")]
pub fn compute_earned_points_wire() -> napi::Result<f64> {
    wire_io(|r, w| {
        let question_points: f64 = r.f64()?;
        let response_ms: f64 = r.f64()?;
        let limit_ms: f64 = r.f64()?;
        let out = &port::compute_earned_points(question_points, response_ms, limit_ms)?;
        w.f64(*out);
        Ok(())
    })
}
