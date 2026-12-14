use crate::json::{self, Json};
use std::collections::{BTreeMap, HashSet};
use std::fs;
use std::path::Path;

/// Reads a JSON object file preserving key-value pairs cleanly.
pub fn read_json_object(path: &Path) -> Result<BTreeMap<String, Json>, String> {
    let text = fs::read_to_string(path)
        .map_err(|e| format!("Failed reading {}: {e}", path.display()))?;
    match json::parse(&text).map_err(|e| format!("Invalid JSON in {}: {e}", path.display()))? {
        Json::Object(map) => Ok(map),
        _ => Err(format!("Expected JSON object in {}", path.display())),
    }
}

/// Matches a leading `speaker(expr): ` prefix (mirroring `^([a-zA-Z0-9_]+\([^)]+\):\s*)`).
fn extract_speaker_prefix(s: &str) -> Option<&str> {
    let bytes = s.as_bytes();
    let mut i = 0;
    while i < bytes.len() && (bytes[i].is_ascii_alphanumeric() || bytes[i] == b'_') {
        i += 1;
    }
    if i == 0 || i >= bytes.len() || bytes[i] != b'(' {
        return None;
    }
    i += 1;
    let expr_start = i;
    while i < bytes.len() && bytes[i] != b')' {
        i += 1;
    }
    if i == expr_start || i + 1 >= bytes.len() || bytes[i] != b')' || bytes[i + 1] != b':' {
        return None;
    }
    i += 2;
    while i < bytes.len() && bytes[i].is_ascii_whitespace() {
        i += 1;
    }
    Some(&s[..i])
}

/// Counts `{...}` placeholder tokens (`{anna}`, `{voice:id}`, `{day}`, etc.).
fn token_counts(s: &str) -> BTreeMap<String, usize> {
    let mut counts = BTreeMap::new();
    let mut rest = s;
    while let Some(open) = rest.find('{') {
        let after_open = &rest[open + 1..];
        if let Some(close) = after_open.find('}') {
            if close > 0 {
                let tok = &rest[open..open + 1 + close + 1];
                *counts.entry(tok.to_owned()).or_insert(0) += 1;
            }
            rest = &after_open[close + 1..];
        } else {
            break;
        }
    }
    counts
}

/// Validates every chunk translation against master key sets, ensures non-empty
/// translations, restores `speaker(expr): ` prefixes if missing, verifies `{...}`
/// placeholder multiset equality, and writes the merged dictionary to `out_rel_path`.
pub fn validate_and_merge(
    work_dir: &Path,
    chunk_rel_paths: &[String],
    master_rel_paths: &[String],
    out_rel_path: &str,
) -> Result<BTreeMap<String, Json>, String> {
    let mut master_keys: HashSet<String> = HashSet::new();
    for rel in master_rel_paths {
        let m = read_json_object(&work_dir.join(rel))?;
        for k in m.keys() {
            master_keys.insert(k.clone());
        }
    }

    let mut merged: BTreeMap<String, Json> = BTreeMap::new();
    for rel in chunk_rel_paths {
        let p = work_dir.join(rel);
        if !p.exists() {
            return Err(format!("Missing chunk file: {}", p.display()));
        }
        let chunk = read_json_object(&p)?;
        let fname = p.file_name().and_then(|s| s.to_str()).unwrap_or(rel);

        for (k, raw_v) in chunk {
            if !master_keys.contains(&k) {
                return Err(format!("Unexpected key in {fname}: {k:?}"));
            }
            let mut v = match raw_v.as_str() {
                Some(s) if !s.trim().is_empty() => s.to_owned(),
                _ => return Err(format!("Empty or non-string translation in {fname} for: {k:?}")),
            };

            if let Some(pref) = extract_speaker_prefix(&k) {
                if !v.starts_with(pref) {
                    if let Some(v_pref) = extract_speaker_prefix(&v) {
                        v = format!("{pref}{}", &v[v_pref.len()..]);
                    } else {
                        v = format!("{pref}{v}");
                    }
                }
            }

            let tk = token_counts(&k);
            let tv = token_counts(&v);
            if tk != tv {
                return Err(format!(
                    "Token mismatch in {fname}:\n  K: {k}\n  V: {v}\n  tk={tk:?} tv={tv:?}"
                ));
            }
            merged.insert(k, Json::String(v));
        }
    }

    let missing_count = master_keys
        .iter()
        .filter(|k| !merged.contains_key(k.as_str()))
        .count();
    if missing_count > 0 {
        return Err(format!("Missing {missing_count} keys from master files"));
    }

    let out_path = work_dir.join(out_rel_path);
    if let Some(parent) = out_path.parent() {
        fs::create_dir_all(parent)
            .map_err(|e| format!("Failed creating {}: {e}", parent.display()))?;
    }
    let out_json = Json::Object(merged.clone()).to_pretty_string();
    fs::write(&out_path, format!("{out_json}\n"))
        .map_err(|e| format!("Failed writing {}: {e}", out_path.display()))?;

    println!("Merged & validated {} entries -> {}", merged.len(), out_path.display());
    Ok(merged)
}
