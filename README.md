# Anna Netorase — Multi-Language Translation Packs

Cross-platform `.anmod` localization packs (Windows & Android) for **Anna Netorase (`>=1.4.0`, Mod Model `1`)**, plus an optional universal **Cheat Console UI** companion mod.

**Author:** Дмитрий Волков

---

## Supported Languages (A–Z)

| Language | Code | Status | Version | Direct Install URL (Android / Add URL) |
| :--- | :---: | :---: | :---: | :--- |
| **Brazilian Portuguese** (`Português BR`) | `pt-br` | Ready | `1.1.0` | `https://raw.githubusercontent.com/Dvolkov-work/anna_netorase_tl/main/dist/tl-pt-br.anmod` |
| **German** (`Deutsch`) | `de` | **Coming Soon** | — | *In development* |
| **Indonesian** | `id` | Ready | `1.1.0` | `https://raw.githubusercontent.com/Dvolkov-work/anna_netorase_tl/main/dist/tl-id.anmod` |
| **Japanese** (`日本語`) | `ja` | Ready | `1.1.0` | `https://raw.githubusercontent.com/Dvolkov-work/anna_netorase_tl/main/dist/tl-ja.anmod` |
| **Russian** (`Русский`) | `ru` | Ready | `1.1.0` | `https://raw.githubusercontent.com/Dvolkov-work/anna_netorase_tl/main/dist/tl-ru.anmod` |
| **Spanish** (`Español`) | `es` | Ready | `1.1.0` | `https://raw.githubusercontent.com/Dvolkov-work/anna_netorase_tl/main/dist/tl-es.anmod` |
| **Thai** (`ภาษาไทย`) | `th` | Ready | `1.1.0` | `https://raw.githubusercontent.com/Dvolkov-work/anna_netorase_tl/main/dist/tl-th.anmod` |
| **Turkish** (`Türkçe`) | `tr` | **Coming Soon** | — | *In development* |
| **Vietnamese** (`Tiếng Việt`) | `vi` | Ready | `1.1.0` | `https://raw.githubusercontent.com/Dvolkov-work/anna_netorase_tl/main/dist/tl-vi.anmod` |

### Optional Companion Mod

| Mod | Version | Languages | Direct Install URL |
| :--- | :---: | :--- | :--- |
| **Cheat Console UI** (`volkov.cheat-console`) | `0.3.2` | `EN` / `ES` / `ID` / `JA` / `PT-BR` / `RU` / `TH` / `VI` | `https://raw.githubusercontent.com/Dvolkov-work/anna_netorase_tl/main/dist/cheat-console.anmod` |

---

## Features

- **Full Game Coverage:** Translates all story dialogues, choices, SMS chats, phone apps, tasks, storylines, bills, tooltips, and minigames (`4,170` content entries + UI & dynamic formatting rules).
- **Voice Memo Subtitles:** Adds synchronized on-screen subtitles beneath all `7` playable voice memos.
- **Native Scripts & Natural Register:** Hand-tuned per language (Japanese Kanji/Kana, Russian Cyrillic with gender agreement, Spanish diacritics, Thai conversational tone, Vietnamese tone marks).
- **Non-Destructive `.anmod` Format:** Works cleanly via the game's built-in mod loader without modifying base game files.

---

## Installation

### Windows (Desktop)
1. Download the `.anmod` file for your language from [`dist/`](dist/).
2. Open the game and go to **Menu → Mods → Add from file**.
3. Select the downloaded `.anmod` file, enable it, and click **Reload now**.

### Android
1. Open the game and go to **Menu → Mods**.
2. Copy one of the **Direct Install URLs** from the table above and paste it into **Add URL**.
3. Enable the mod and tap **Reload now**.

> **Note:** Only enable **one** translation pack (`tl.*`) at a time. When switching languages on an existing save, remove or disable the previous translation pack first.

---

## Building from Source

This repository includes `anmod_tl`, a zero-dependency Rust CLI validator and `.anmod` packager:

```bash
cargo build --release
./target/release/anmod_tl validate --all
./target/release/anmod_tl build --all
```

Other commands:
- `./target/release/anmod_tl prepare-en` — regenerates split pure-English key templates under `master_en/`.
- `./target/release/anmod_tl serve --port 8766` — serves `dist/` locally over HTTP with CORS headers for testing.
