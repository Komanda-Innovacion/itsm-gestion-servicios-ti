//! The Rust port of `src/types/quiz.ts`.
//!
//! Replace each `unimplemented!` with the port of the source function. Return `Err` where
//! the source throws or raises: the caller gets an error there too. After changing a
//! signature, run `rust-anything refresh` to regenerate the bindings. `rust-anything diff` checks
//! behavior against what the source recorded.

#![forbid(unsafe_code)]

/// Equivalente a `Math.round` de JS: V8 devuelve el propio valor cuando ya es entero
/// (evita el doble redondeo de `floor(x + 0.5)` en magnitudes grandes), media hacia
/// +infinito y conserva `-0`.
fn math_round(x: f64) -> f64 {
    if x == x.floor() {
        return x;
    }
    let rounded = (x + 0.5).floor();
    if rounded == 0.0 && x.is_sign_negative() {
        -0.0
    } else {
        rounded
    }
}

/// `Math.min` de JS propaga NaN (a diferencia de `f64::min` de Rust).
fn math_min(a: f64, b: f64) -> f64 {
    if a.is_nan() || b.is_nan() {
        f64::NAN
    } else {
        a.min(b)
    }
}

/// `Math.max` de JS propaga NaN (a diferencia de `f64::max` de Rust).
fn math_max(a: f64, b: f64) -> f64 {
    if a.is_nan() || b.is_nan() {
        f64::NAN
    } else {
        a.max(b)
    }
}

/// Port of `computeEarnedPoints` (`src/types/quiz.ts:196`).
pub fn compute_earned_points(
    question_points: f64,
    response_ms: f64,
    limit_ms: f64,
) -> Result<f64, String> {
    if limit_ms <= 0.0 {
        return Ok(math_round(question_points * 0.5));
    }
    let capped = math_max(0.0, math_min(response_ms, limit_ms));
    let factor = 0.5 + 0.5 * (1.0 - capped / limit_ms);
    Ok(math_round(question_points * factor))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn casos_basicos() {
        assert_eq!(compute_earned_points(1000.0, 0.0, 20_000.0), Ok(1000.0));
        assert_eq!(compute_earned_points(1000.0, 20_000.0, 20_000.0), Ok(500.0));
        assert_eq!(compute_earned_points(1000.0, 10_000.0, 20_000.0), Ok(750.0));
        assert_eq!(compute_earned_points(1000.0, 60_000.0, 20_000.0), Ok(500.0));
        assert_eq!(compute_earned_points(2000.0, 2_500.0, 5_000.0), Ok(1500.0));
        assert_eq!(compute_earned_points(1000.0, 1234.0, 0.0), Ok(500.0));
    }
}
