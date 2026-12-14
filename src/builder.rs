use crate::json::{self, Json};
use crate::validator::{read_json_object, validate_and_merge};
use std::collections::BTreeMap;
use std::fs;
use std::path::Path;
use std::process::Command;

pub struct LangConfig {
    pub lang: String,
    pub mod_id: String,
    pub name: String,
    pub version: String,
    pub model: u32,
    pub game_version: String,
    pub author: String,
    pub description: String,
    pub priority: u32,
    pub out_content: String,
    pub registry_ids: String,
    pub chunks: Vec<String>,
    pub masters: Vec<String>,
    pub ui_files: Vec<String>,
}

/// Loads `langs/<lang>/config.json`.
pub fn load_config(work_dir: &Path, lang: &str) -> Result<LangConfig, String> {
    let cfg_path = work_dir.join("langs").join(lang).join("config.json");
    let raw = fs::read_to_string(&cfg_path)
        .map_err(|e| format!("Failed reading {}: {e}", cfg_path.display()))?;
    let val = json::parse(&raw)
        .map_err(|e| format!("Invalid config JSON in {}: {e}", cfg_path.display()))?;

    Ok(LangConfig {
        lang: val.get_str("lang")?,
        mod_id: val.get_str("mod_id")?,
        name: val.get_str("name")?,
        version: val.get_str("version")?,
        model: val.get_u32("model")?,
        game_version: val.get_str("gameVersion")?,
        author: val.get_str("author")?,
        description: val.get_str("description")?,
        priority: val.get_u32("priority")?,
        out_content: val.get_str("out_content")?,
        registry_ids: val.get_str("registry_ids")?,
        chunks: val.get_str_array("chunks")?,
        masters: val.get_str_array("masters")?,
        ui_files: val.get_str_array("ui_files")?,
    })
}

/// Lists available language codes under `langs/*/config.json`.
pub fn discover_langs(work_dir: &Path) -> Result<Vec<String>, String> {
    let langs_dir = work_dir.join("langs");
    let mut out = Vec::new();
    let entries = fs::read_dir(&langs_dir)
        .map_err(|e| format!("Failed reading {}: {e}", langs_dir.display()))?;
    for ent in entries.flatten() {
        let p = ent.path();
        if p.is_dir() && p.join("config.json").exists() {
            if let Some(name) = p.file_name().and_then(|s| s.to_str()) {
                out.push(name.to_owned());
            }
        }
    }
    out.sort();
    Ok(out)
}

/// Validates translation chunks and, if `build_pack` is true, generates
/// `mod_build/<mod_id>/{mod.json,mod.js}` and packages `dist/tl-<lang>.anmod`.
pub fn run_lang(work_dir: &Path, lang: &str, build_pack: bool) -> Result<(), String> {
    let cfg = load_config(work_dir, lang)?;
    let content_map = validate_and_merge(work_dir, &cfg.chunks, &cfg.masters, &cfg.out_content)?;
    if !build_pack {
        return Ok(());
    }

    let mut clean_ui: BTreeMap<String, Json> = BTreeMap::new();
    for rel in &cfg.ui_files {
        let m = read_json_object(&work_dir.join(rel))?;
        for (k, v) in m {
            if let Some(s) = v.as_str() {
                if !s.trim().is_empty() && s.trim() != k.trim() {
                    clean_ui.insert(k, Json::String(s.to_owned()));
                }
            }
        }
    }
    let extra_ui = read_json_object(&work_dir.join("langs").join(lang).join("extra_ui.json"))?;
    for (k, v) in extra_ui {
        clean_ui.insert(k, v);
    }

    let memo_raw = fs::read_to_string(work_dir.join("langs").join(lang).join("memo_subs.json"))
        .map_err(|e| format!("Failed reading memo_subs.json: {e}"))?;
    let memo_val = json::parse(&memo_raw)
        .map_err(|e| format!("Invalid memo_subs.json: {e}"))?;

    let reg_raw = fs::read_to_string(work_dir.join(&cfg.registry_ids))
        .map_err(|e| format!("Failed reading registry_ids: {e}"))?;
    let reg_val = json::parse(&reg_raw)
        .map_err(|e| format!("Invalid registry_ids JSON: {e}"))?;

    let rules_js = fs::read_to_string(work_dir.join("langs").join(lang).join("rules.js"))
        .map_err(|e| format!("Failed reading rules.js: {e}"))?;
    let runtime_js = fs::read_to_string(work_dir.join("templates").join("mod_runtime.js"))
        .map_err(|e| format!("Failed reading templates/mod_runtime.js: {e}"))?;

    let build_dir = work_dir.join("mod_build").join(&cfg.mod_id);
    let dist_dir = work_dir.join("dist");
    fs::create_dir_all(&build_dir)
        .map_err(|e| format!("Failed creating {}: {e}", build_dir.display()))?;
    fs::create_dir_all(&dist_dir)
        .map_err(|e| format!("Failed creating {}: {e}", dist_dir.display()))?;

    let mut manifest = BTreeMap::new();
    manifest.insert("id".to_owned(), Json::String(cfg.mod_id.clone()));
    manifest.insert("name".to_owned(), Json::String(cfg.name.clone()));
    manifest.insert("version".to_owned(), Json::String(cfg.version.clone()));
    manifest.insert("model".to_owned(), Json::Number(cfg.model as f64, cfg.model.to_string()));
    manifest.insert("gameVersion".to_owned(), Json::String(cfg.game_version.clone()));
    manifest.insert("author".to_owned(), Json::String(cfg.author.clone()));
    manifest.insert("description".to_owned(), Json::String(cfg.description.clone()));
    manifest.insert("entry".to_owned(), Json::String("mod.js".to_owned()));
    manifest.insert("priority".to_owned(), Json::Number(cfg.priority as f64, cfg.priority.to_string()));

    let manifest_path = build_dir.join("mod.json");
    fs::write(&manifest_path, format!("{}\n", Json::Object(manifest).to_pretty_string()))
        .map_err(|e| format!("Failed writing mod.json: {e}"))?;

    let known_ids_s = reg_val.to_compact_string();
    let content_map_s = Json::Object(content_map).to_compact_string();
    let ui_map_s = Json::Object(clean_ui).to_compact_string();
    let memo_subs_s = memo_val.to_pretty_string();

    let mut mod_js = String::with_capacity(content_map_s.len() + rules_js.len() + runtime_js.len() + 4096);
    mod_js.push_str(&format!(
        "// Auto-generated cross-platform translation mod ({}) v{}\n",
        cfg.lang, cfg.version
    ));
    mod_js.push_str(&format!(
        "const MOD_LANG = {};\ntry {{ globalThis.__ANMOD_LANG__ = MOD_LANG; }} catch {{}}\n",
        Json::String(cfg.lang.clone()).to_compact_string()
    ));
    mod_js.push_str(&format!("const KNOWN_IDS = {known_ids_s};\n"));
    mod_js.push_str(&format!("const CONTENT_MAP = {content_map_s};\n"));
    mod_js.push_str(&format!("const UI_MAP = {ui_map_s};\n"));
    mod_js.push_str(&format!("const MEMO_SUBS = {memo_subs_s};\n\n"));
    mod_js.push_str(rules_js.trim_end());
    mod_js.push_str("\n\n");
    mod_js.push_str(runtime_js.trim_start());

    let mod_js_path = build_dir.join("mod.js");
    fs::write(&mod_js_path, &mod_js)
        .map_err(|e| format!("Failed writing mod.js: {e}"))?;

    let pack_name = format!("tl-{}.anmod", cfg.lang);
    let anmod_path = dist_dir.join(&pack_name);
    write_anmod_zip(&anmod_path, &manifest_path, &mod_js_path)?;

    let kb = fs::metadata(&anmod_path).map(|m| m.len() as f64 / 1024.0).unwrap_or(0.0);
    println!("Built {} ({kb:.1} KB)", anmod_path.display());
    Ok(())
}

fn write_anmod_zip(anmod_path: &Path, manifest_path: &Path, mod_js_path: &Path) -> Result<(), String> {
    if anmod_path.exists() {
        fs::remove_file(anmod_path)
            .map_err(|e| format!("Failed removing old {}: {e}", anmod_path.display()))?;
    }
    let out = Command::new("zip")
        .env("TZ", "UTC")
        .arg("-9")
        .arg("-j")
        .arg("-q")
        .arg("-X")
        .arg(anmod_path)
        .arg(manifest_path)
        .arg(mod_js_path)
        .output()
        .map_err(|e| format!("Failed executing zip: {e}"))?;
    if !out.status.success() {
        let stderr = String::from_utf8_lossy(&out.stderr);
        return Err(format!("zip failed ({}): {stderr}", out.status));
    }
    Ok(())
}
