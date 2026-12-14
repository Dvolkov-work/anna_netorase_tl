use crate::json::Json;
use crate::validator::read_json_object;
use std::collections::{BTreeMap, BTreeSet};
use std::fs;
use std::path::Path;

fn write_empty_key_map(path: &Path, keys: &[String]) -> Result<(), String> {
    let mut map = BTreeMap::new();
    for k in keys {
        map.insert(k.clone(), Json::String(String::new()));
    }
    let body = Json::Object(map).to_pretty_string();
    fs::write(path, format!("{body}\n"))
        .map_err(|e| format!("Failed writing {}: {e}", path.display()))
}

/// Splits deduplicated English content keys in `master_en/master_content.json`
/// into evenly sized pure-English translation templates (`master_en/part_00.json`..`part_11.json`).
pub fn prepare_english_templates(work_dir: &Path) -> Result<(), String> {
    let out_dir = work_dir.join("master_en");
    fs::create_dir_all(&out_dir)
        .map_err(|e| format!("Failed creating {}: {e}", out_dir.display()))?;

    let master_obj = read_json_object(&out_dir.join("master_content.json"))?;
    let content_keys: BTreeSet<String> = master_obj.keys().cloned().collect();
    let all_content: Vec<String> = content_keys.into_iter().collect();
    write_empty_key_map(&out_dir.join("master_content.json"), &all_content)?;

    if let Ok(entries) = fs::read_dir(&out_dir) {
        for ent in entries.flatten() {
            let p = ent.path();
            if let Some(name) = p.file_name().and_then(|s| s.to_str()) {
                if name.starts_with("part_") && name.ends_with(".json") {
                    let _ = fs::remove_file(p);
                }
            }
        }
    }

    let parts = 12usize;
    let chunk_size = (all_content.len() + parts - 1) / parts;
    let mut actual_parts = 0usize;
    for (idx, slice) in all_content.chunks(chunk_size).enumerate() {
        let path = out_dir.join(format!("part_{idx:02}.json"));
        write_empty_key_map(&path, slice)?;
        actual_parts += 1;
    }

    let ui_obj = read_json_object(&out_dir.join("ui_all.json"))?;
    let all_ui: Vec<String> = ui_obj.keys().cloned().collect();
    write_empty_key_map(&out_dir.join("ui_all.json"), &all_ui)?;

    let extra_obj = read_json_object(&out_dir.join("extra_ui_en.json"))?;
    let extra_keys: Vec<String> = extra_obj.keys().cloned().collect();
    write_empty_key_map(&out_dir.join("extra_ui_en.json"), &extra_keys)?;

    println!(
        "Prepared English-only templates in {}: {} content keys ({} parts), {} ui keys, {} extra_ui keys",
        out_dir.display(),
        all_content.len(),
        actual_parts,
        all_ui.len(),
        extra_keys.len()
    );
    Ok(())
}
