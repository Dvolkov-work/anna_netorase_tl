use std::fs;
use std::io::{Read, Write};
use std::net::{TcpListener, TcpStream};
use std::path::{Component, Path, PathBuf};
use std::thread;

/// Runs a lightweight HTTP/1.1 static file server with CORS headers for `.anmod` URL installs.
pub fn serve_dist(dist_dir: &Path, port: u16) -> Result<(), String> {
    let addr = format!("127.0.0.1:{port}");
    let listener = TcpListener::bind(&addr)
        .map_err(|e| format!("Failed to bind {addr}: {e}"))?;
    println!("CORS HTTP server listening on http://{addr} (serving {})", dist_dir.display());

    let root = dist_dir.to_path_buf();
    for stream in listener.incoming() {
        match stream {
            Ok(s) => {
                let r = root.clone();
                thread::spawn(move || handle_client(s, &r));
            }
            Err(e) => eprintln!("Accept error: {e}"),
        }
    }
    Ok(())
}

fn safe_join(root: &Path, req_path: &str) -> Option<PathBuf> {
    let clean = req_path.split('?').next().unwrap_or("/");
    let trimmed = clean.trim_start_matches('/');
    let mut out = root.to_path_buf();
    for comp in Path::new(trimmed).components() {
        match comp {
            Component::Normal(seg) => out.push(seg),
            Component::CurDir => {}
            _ => return None,
        }
    }
    Some(out)
}

fn content_type(path: &Path) -> &'static str {
    match path.extension().and_then(|s| s.to_str()).unwrap_or("") {
        "anmod" | "zip" => "application/octet-stream",
        "json" => "application/json; charset=utf-8",
        "js" => "text/javascript; charset=utf-8",
        "html" => "text/html; charset=utf-8",
        _ => "application/octet-stream",
    }
}

fn handle_client(mut stream: TcpStream, root: &Path) {
    let mut buf = [0u8; 4096];
    let n = match stream.read(&mut buf) {
        Ok(n) if n > 0 => n,
        _ => return,
    };
    let req = String::from_utf8_lossy(&buf[..n]);
    let first_line = req.lines().next().unwrap_or("");
    let mut parts = first_line.split_whitespace();
    let method = parts.next().unwrap_or("");
    let raw_target = parts.next().unwrap_or("/");

    let cors = "Access-Control-Allow-Origin: *\r\nAccess-Control-Allow-Methods: GET, HEAD, OPTIONS\r\nAccess-Control-Allow-Headers: *\r\n";

    if method == "OPTIONS" {
        let resp = format!("HTTP/1.1 204 No Content\r\n{cors}Content-Length: 0\r\nConnection: close\r\n\r\n");
        let _ = stream.write_all(resp.as_bytes());
        return;
    }

    if method != "GET" && method != "HEAD" {
        let resp = format!("HTTP/1.1 405 Method Not Allowed\r\n{cors}Content-Length: 0\r\nConnection: close\r\n\r\n");
        let _ = stream.write_all(resp.as_bytes());
        return;
    }

    if raw_target == "/" {
        let mut body = String::from("Available .anmod packages:\n");
        if let Ok(entries) = fs::read_dir(root) {
            for e in entries.flatten() {
                if let Some(name) = e.file_name().to_str() {
                    body.push_str(&format!("- {name}\n"));
                }
            }
        }
        let header = format!(
            "HTTP/1.1 200 OK\r\n{cors}Content-Type: text/plain; charset=utf-8\r\nContent-Length: {}\r\nConnection: close\r\n\r\n",
            body.len()
        );
        let _ = stream.write_all(header.as_bytes());
        if method == "GET" {
            let _ = stream.write_all(body.as_bytes());
        }
        return;
    }

    let Some(file_path) = safe_join(root, raw_target) else {
        let resp = format!("HTTP/1.1 400 Bad Request\r\n{cors}Content-Length: 0\r\nConnection: close\r\n\r\n");
        let _ = stream.write_all(resp.as_bytes());
        return;
    };

    if !file_path.is_file() {
        let resp = format!("HTTP/1.1 404 Not Found\r\n{cors}Content-Length: 0\r\nConnection: close\r\n\r\n");
        let _ = stream.write_all(resp.as_bytes());
        return;
    }

    match fs::read(&file_path) {
        Ok(data) => {
            let ctype = content_type(&file_path);
            let header = format!(
                "HTTP/1.1 200 OK\r\n{cors}Content-Type: {ctype}\r\nContent-Length: {}\r\nConnection: close\r\n\r\n",
                data.len()
            );
            let _ = stream.write_all(header.as_bytes());
            if method == "GET" {
                let _ = stream.write_all(&data);
            }
        }
        Err(_) => {
            let resp = format!("HTTP/1.1 500 Internal Server Error\r\n{cors}Content-Length: 0\r\nConnection: close\r\n\r\n");
            let _ = stream.write_all(resp.as_bytes());
        }
    }
}
