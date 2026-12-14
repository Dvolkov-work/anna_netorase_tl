mod builder;
mod json;
mod prepare;
mod server;
mod validator;

use std::env;
use std::path::PathBuf;
use std::process;

fn resolve_work_dir() -> PathBuf {
    env::current_dir().unwrap_or_else(|_| PathBuf::from("."))
}

fn print_usage() {
    eprintln!(
        "Usage:\n  anmod_tl build [<lang>|--all]     Validate chunks & build .anmod (default: --all)\n  anmod_tl validate [<lang>|--all]  Validate & merge chunks only (default: --all)\n  anmod_tl prepare-en               Export pure-English key-only templates into master_en/\n  anmod_tl serve [--port 8766]      Serve dist/ over HTTP with CORS headers"
    );
}

fn target_langs(work_dir: &PathBuf, args: &[String]) -> Result<Vec<String>, String> {
    if args.is_empty() || args.iter().any(|a| a == "--all") {
        let langs = builder::discover_langs(work_dir)?;
        if langs.is_empty() {
            return Err("No languages found under langs/".into());
        }
        return Ok(langs);
    }
    Ok(vec![args[0].clone()])
}

fn main() {
    let args: Vec<String> = env::args().skip(1).collect();
    let work_dir = resolve_work_dir();

    let (cmd, rest): (&str, &[String]) = match args.first().map(String::as_str) {
        Some("build") => ("build", &args[1..]),
        Some("validate") => ("validate", &args[1..]),
        Some("prepare-en") => ("prepare-en", &args[1..]),
        Some("serve") => ("serve", &args[1..]),
        Some("-h" | "--help" | "help") => {
            print_usage();
            return;
        }
        None => ("build", &[]),
        Some(other) => {
            eprintln!("Unknown command: {other}");
            print_usage();
            process::exit(2);
        }
    };

    let res = match cmd {
        "build" => target_langs(&work_dir, rest).and_then(|langs| {
            for lang in langs {
                builder::run_lang(&work_dir, &lang, true)?;
            }
            Ok(())
        }),
        "validate" => target_langs(&work_dir, rest).and_then(|langs| {
            for lang in langs {
                builder::run_lang(&work_dir, &lang, false)?;
            }
            Ok(())
        }),
        "prepare-en" => prepare::prepare_english_templates(&work_dir),
        "serve" => {
            let mut port: u16 = 8766;
            let mut i = 0;
            while i < rest.len() {
                if rest[i] == "--port" && i + 1 < rest.len() {
                    port = rest[i + 1].parse().unwrap_or(8766);
                    i += 2;
                } else {
                    i += 1;
                }
            }
            server::serve_dist(&work_dir.join("dist"), port)
        }
        _ => unreachable!(),
    };

    if let Err(err) = res {
        eprintln!("Error: {err}");
        process::exit(1);
    }
}
