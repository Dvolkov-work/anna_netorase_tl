use std::collections::BTreeMap;
use std::fmt;

/// Minimal RFC 8259 JSON AST and serializer with full UTF-8 + surrogate-pair support.
#[derive(Debug, Clone, PartialEq)]
pub enum Json {
    Null,
    Bool(bool),
    Number(f64, String),
    String(String),
    Array(Vec<Json>),
    Object(BTreeMap<String, Json>),
}

impl Json {
    pub fn as_str(&self) -> Option<&str> {
        match self {
            Json::String(s) => Some(s.as_str()),
            _ => None,
        }
    }

    pub fn as_object(&self) -> Option<&BTreeMap<String, Json>> {
        match self {
            Json::Object(m) => Some(m),
            _ => None,
        }
    }

    pub fn get(&self, key: &str) -> Option<&Json> {
        self.as_object().and_then(|m| m.get(key))
    }

    pub fn as_u64(&self) -> Option<u64> {
        match self {
            Json::Number(_, raw) => raw.parse::<u64>().ok(),
            _ => None,
        }
    }

    pub fn get_str(&self, key: &str) -> Result<String, String> {
        self.get(key)
            .and_then(Json::as_str)
            .map(str::to_owned)
            .ok_or_else(|| format!("Missing string field '{key}'"))
    }

    pub fn get_u32(&self, key: &str) -> Result<u32, String> {
        self.get(key)
            .and_then(Json::as_u64)
            .and_then(|n| u32::try_from(n).ok())
            .ok_or_else(|| format!("Missing integer field '{key}'"))
    }

    pub fn get_str_array(&self, key: &str) -> Result<Vec<String>, String> {
        let arr = match self.get(key) {
            Some(Json::Array(a)) => a,
            _ => return Err(format!("Missing array field '{key}'")),
        };
        let mut out = Vec::with_capacity(arr.len());
        for item in arr {
            let s = item
                .as_str()
                .ok_or_else(|| format!("Expected string inside '{key}'"))?;
            out.push(s.to_owned());
        }
        Ok(out)
    }

    pub fn to_compact_string(&self) -> String {
        let mut out = String::new();
        write_json(&mut out, self, None, 0);
        out
    }

    pub fn to_pretty_string(&self) -> String {
        let mut out = String::new();
        write_json(&mut out, self, Some(2), 0);
        out
    }
}

pub fn parse(input: &str) -> Result<Json, String> {
    let bytes = input.as_bytes();
    let mut idx = 0;
    // Strip optional UTF-8 BOM
    if bytes.starts_with(&[0xEF, 0xBB, 0xBF]) {
        idx = 3;
    }
    let val = parse_value(input, bytes, &mut idx)?;
    skip_ws(bytes, &mut idx);
    if idx < bytes.len() {
        return Err(format!("Trailing characters at byte {idx}"));
    }
    Ok(val)
}

fn skip_ws(b: &[u8], i: &mut usize) {
    while *i < b.len() && matches!(b[*i], b' ' | b'\t' | b'\r' | b'\n') {
        *i += 1;
    }
}

fn parse_value(src: &str, b: &[u8], i: &mut usize) -> Result<Json, String> {
    skip_ws(b, i);
    if *i >= b.len() {
        return Err("Unexpected EOF".into());
    }
    match b[*i] {
        b'"' => Ok(Json::String(parse_string(src, b, i)?)),
        b'{' => parse_object(src, b, i),
        b'[' => parse_array(src, b, i),
        b't' if b[*i..].starts_with(b"true") => {
            *i += 4;
            Ok(Json::Bool(true))
        }
        b'f' if b[*i..].starts_with(b"false") => {
            *i += 5;
            Ok(Json::Bool(false))
        }
        b'n' if b[*i..].starts_with(b"null") => {
            *i += 4;
            Ok(Json::Null)
        }
        b'-' | b'0'..=b'9' => parse_number(src, b, i),
        ch => Err(format!("Unexpected byte '{}' at {i}", ch as char)),
    }
}

fn parse_hex4(b: &[u8], i: &mut usize) -> Result<u16, String> {
    if *i + 4 > b.len() {
        return Err("Truncated \\u escape".into());
    }
    let hex = std::str::from_utf8(&b[*i..*i + 4]).map_err(|_| "Invalid UTF-8 in \\u".to_owned())?;
    *i += 4;
    u16::from_str_radix(hex, 16).map_err(|_| format!("Invalid hex escape \\u{hex}"))
}

fn parse_string(src: &str, b: &[u8], i: &mut usize) -> Result<String, String> {
    *i += 1; // skip opening '"'
    let mut out = String::new();
    let mut start = *i;
    while *i < b.len() {
        match b[*i] {
            b'"' => {
                out.push_str(&src[start..*i]);
                *i += 1;
                return Ok(out);
            }
            b'\\' => {
                out.push_str(&src[start..*i]);
                *i += 1;
                if *i >= b.len() {
                    return Err("Unterminated escape".into());
                }
                match b[*i] {
                    b'"' => { out.push('"'); *i += 1; }
                    b'\\' => { out.push('\\'); *i += 1; }
                    b'/' => { out.push('/'); *i += 1; }
                    b'b' => { out.push('\u{0008}'); *i += 1; }
                    b'f' => { out.push('\u{000C}'); *i += 1; }
                    b'n' => { out.push('\n'); *i += 1; }
                    b'r' => { out.push('\r'); *i += 1; }
                    b't' => { out.push('\t'); *i += 1; }
                    b'u' => {
                        *i += 1;
                        let u1 = parse_hex4(b, i)?;
                        if (0xD800..=0xDBFF).contains(&u1) && *i + 2 <= b.len() && b[*i] == b'\\' && b[*i + 1] == b'u' {
                            *i += 2;
                            let u2 = parse_hex4(b, i)?;
                            if !(0xDC00..=0xDFFF).contains(&u2) {
                                return Err("Invalid low surrogate".into());
                            }
                            let cp = 0x10000 + (((u1 as u32 - 0xD800) << 10) | (u2 as u32 - 0xDC00));
                            let ch = char::from_u32(cp).ok_or("Invalid Unicode scalar")?;
                            out.push(ch);
                        } else {
                            let ch = char::from_u32(u1 as u32).ok_or("Unpaired surrogate in \\u")?;
                            out.push(ch);
                        }
                    }
                    other => return Err(format!("Bad escape \\{} at {i}", other as char)),
                }
                start = *i;
            }
            0x00..=0x1F => return Err(format!("Unescaped control char in string at {i}")),
            _ => *i += 1,
        }
    }
    Err("Unterminated string".into())
}

fn parse_number(src: &str, b: &[u8], i: &mut usize) -> Result<Json, String> {
    let start = *i;
    if b[*i] == b'-' {
        *i += 1;
    }
    while *i < b.len() && b[*i].is_ascii_digit() {
        *i += 1;
    }
    if *i < b.len() && b[*i] == b'.' {
        *i += 1;
        while *i < b.len() && b[*i].is_ascii_digit() {
            *i += 1;
        }
    }
    if *i < b.len() && matches!(b[*i], b'e' | b'E') {
        *i += 1;
        if *i < b.len() && matches!(b[*i], b'+' | b'-') {
            *i += 1;
        }
        while *i < b.len() && b[*i].is_ascii_digit() {
            *i += 1;
        }
    }
    let raw = &src[start..*i];
    let n: f64 = raw.parse().map_err(|_| format!("Invalid number '{raw}'"))?;
    Ok(Json::Number(n, raw.to_owned()))
}

fn parse_array(src: &str, b: &[u8], i: &mut usize) -> Result<Json, String> {
    *i += 1; // skip '['
    let mut items = Vec::new();
    skip_ws(b, i);
    if *i < b.len() && b[*i] == b']' {
        *i += 1;
        return Ok(Json::Array(items));
    }
    loop {
        items.push(parse_value(src, b, i)?);
        skip_ws(b, i);
        if *i >= b.len() {
            return Err("Unterminated array".into());
        }
        match b[*i] {
            b',' => *i += 1,
            b']' => { *i += 1; return Ok(Json::Array(items)); }
            ch => return Err(format!("Expected ',' or ']' in array at {i}, got '{}'", ch as char)),
        }
    }
}

fn parse_object(src: &str, b: &[u8], i: &mut usize) -> Result<Json, String> {
    *i += 1; // skip '{'
    let mut map = BTreeMap::new();
    skip_ws(b, i);
    if *i < b.len() && b[*i] == b'}' {
        *i += 1;
        return Ok(Json::Object(map));
    }
    loop {
        skip_ws(b, i);
        if *i >= b.len() || b[*i] != b'"' {
            return Err(format!("Expected object key string at {i}"));
        }
        let key = parse_string(src, b, i)?;
        skip_ws(b, i);
        if *i >= b.len() || b[*i] != b':' {
            return Err(format!("Expected ':' after object key at {i}"));
        }
        *i += 1;
        let val = parse_value(src, b, i)?;
        map.insert(key, val);
        skip_ws(b, i);
        if *i >= b.len() {
            return Err("Unterminated object".into());
        }
        match b[*i] {
            b',' => *i += 1,
            b'}' => { *i += 1; return Ok(Json::Object(map)); }
            ch => return Err(format!("Expected ',' or '}}' in object at {i}, got '{}'", ch as char)),
        }
    }
}

pub fn escape_str(s: &str, out: &mut String) {
    out.push('"');
    for ch in s.chars() {
        match ch {
            '"' => out.push_str("\\\""),
            '\\' => out.push_str("\\\\"),
            '\u{0008}' => out.push_str("\\b"),
            '\u{000C}' => out.push_str("\\f"),
            '\n' => out.push_str("\\n"),
            '\r' => out.push_str("\\r"),
            '\t' => out.push_str("\\t"),
            c if (c as u32) < 0x20 => {
                use std::fmt::Write;
                let _ = write!(out, "\\u{:04x}", c as u32);
            }
            c => out.push(c),
        }
    }
    out.push('"');
}

fn write_json(out: &mut String, val: &Json, indent: Option<usize>, depth: usize) {
    match val {
        Json::Null => out.push_str("null"),
        Json::Bool(true) => out.push_str("true"),
        Json::Bool(false) => out.push_str("false"),
        Json::Number(_, raw) => out.push_str(raw),
        Json::String(s) => escape_str(s, out),
        Json::Array(arr) => {
            if arr.is_empty() {
                out.push_str("[]");
                return;
            }
            out.push('[');
            for (idx, item) in arr.iter().enumerate() {
                if idx > 0 {
                    out.push(',');
                }
                if let Some(step) = indent {
                    out.push('\n');
                    for _ in 0..((depth + 1) * step) { out.push(' '); }
                }
                write_json(out, item, indent, depth + 1);
            }
            if let Some(step) = indent {
                out.push('\n');
                for _ in 0..(depth * step) { out.push(' '); }
            }
            out.push(']');
        }
        Json::Object(map) => {
            if map.is_empty() {
                out.push_str("{}");
                return;
            }
            out.push('{');
            for (idx, (k, v)) in map.iter().enumerate() {
                if idx > 0 {
                    out.push(',');
                }
                if let Some(step) = indent {
                    out.push('\n');
                    for _ in 0..((depth + 1) * step) { out.push(' '); }
                }
                escape_str(k, out);
                out.push(':');
                if indent.is_some() {
                    out.push(' ');
                }
                write_json(out, v, indent, depth + 1);
            }
            if let Some(step) = indent {
                out.push('\n');
                for _ in 0..(depth * step) { out.push(' '); }
            }
            out.push('}');
        }
    }
}

impl fmt::Display for Json {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.write_str(&self.to_compact_string())
    }
}
