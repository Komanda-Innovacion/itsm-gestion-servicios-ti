//! The Rust port of `src/utils/formatters.ts`. Generado por rust-anything.

#![forbid(unsafe_code)]

use chrono::{DateTime, Datelike, NaiveDateTime, TimeZone, Utc};
use chrono_tz::America::Mazatlan;

fn round(x: f64) -> f64 {
    let r = if x == x.floor() { x } else { (x + 0.5).floor() };
    if r == 0.0 && x.is_sign_negative() {
        -0.0
    } else {
        r
    }
}

pub fn format_currency(value: f64) -> Result<String, String> {
    let a = value.abs();
    let s = if value.is_sign_negative() { "-" } else { "" };
    if a.is_nan() {
        return Ok(format!("{s}$NaN"));
    }
    if a.is_infinite() {
        return Ok(format!("{s}$∞"));
    }
    let n = if a >= 1e21 {
        let sci = format!("{a:e}");
        let (m, e) = sci.split_once('e').unwrap_or((&sci, "0"));
        let d: String = m.chars().filter(|c| c.is_ascii_digit()).collect();
        let d = d.trim_end_matches('0');
        let z = (e.parse::<i32>().unwrap_or(0) + 1 - d.len() as i32).max(0) as usize;
        format!("{d}{}", "0".repeat(z))
    } else {
        format!("{:.2}", round(a * 100.0) / 100.0)
    };
    let (i, f) = n.split_once('.').unwrap_or((&n, "00"));
    let g = i
        .chars()
        .rev()
        .enumerate()
        .fold(String::new(), |mut g, (j, c)| {
            if j > 0 && j % 3 == 0 {
                g.insert(0, ',');
            }
            g.insert(0, c);
            g
        });
    Ok(format!("{s}${g}.{f}"))
}

pub fn format_date(date: String) -> Result<String, String> {
    let dt = parse(&date).ok_or("RangeError: Invalid time value")?;
    let l = Mazatlan.from_utc_datetime(&dt.naive_utc());
    Ok(format!("{}/{}/{}", l.day(), l.month(), l.year()))
}

fn parse(s: &str) -> Option<DateTime<Utc>> {
    let s = s.trim();
    if let Ok(d) = DateTime::parse_from_rfc3339(s) {
        return Some(d.with_timezone(&Utc));
    }
    for f in ["%Y-%m-%d %H:%M:%S%.f", "%Y-%m-%d %H:%M:%S", "%Y-%m-%d"] {
        if let Ok(n) = NaiveDateTime::parse_from_str(s, f) {
            return Some(Utc.from_utc_datetime(&n));
        }
    }
    let groups: Vec<&str> = s
        .split(|c: char| !c.is_ascii_digit())
        .filter(|g| !g.is_empty())
        .collect();
    let d = groups.last().copied().unwrap_or("");
    let prev = s.strip_suffix(d).and_then(|p| p.chars().last());
    if (1..=2).contains(&d.len())
        && s.ends_with(d)
        && groups.len() == 1
        && prev.is_none_or(|c| c.is_ascii() && !c.is_alphanumeric())
    {
        let y = d.parse::<i32>().ok()?;
        let day = chrono::NaiveDate::from_ymd_opt(2000 + y, 1, 1)?;
        return Mazatlan
            .from_local_datetime(&day.and_hms_opt(0, 0, 0)?)
            .single()
            .map(|l| l.with_timezone(&Utc));
    }
    None
}

pub fn format_bytes(bytes: f64) -> Result<String, String> {
    if bytes == 0.0 {
        return Ok("0 Bytes".into());
    }
    let k = 1024.0_f64;
    let i = (bytes.ln() / k.ln()).floor();
    let sizes = ["Bytes", "KB", "MB", "GB"];
    let u = if i < 0.0 || i >= 4.0 || i.is_nan() {
        "undefined"
    } else {
        sizes[i as usize]
    };
    let n = round((bytes / k.powf(i)) * 100.0) / 100.0;
    let v = if n.is_infinite() {
        if n.is_sign_negative() {
            "-Infinity"
        } else {
            "Infinity"
        }
        .into()
    } else {
        n.to_string()
    };
    Ok(format!("{v} {u}"))
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn basicos() {
        assert_eq!(format_bytes(1024.0), Ok("1 KB".into()));
    }
}
