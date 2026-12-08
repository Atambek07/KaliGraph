# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [0.2.1] - 2026-12-08

### Fixed
- Телефон: приложение открывалось с ошибкой «Не удалось открыть веб-страницу» — интерфейс лежал в APK не в той папке.
- Телефон: между словами больше места (пробел ×1.5), на бумаге слова больше не сливаются.
- APK подписывается постоянным ключом: следующие версии ставятся поверх без удаления.
  Один раз, при переходе на 0.2.1, старое приложение нужно удалить.

## [0.2.0] - 2026-12-08

### Added
- Режим «Конспект в тетради» (ПК и телефон): тетрадь раскрыта на две страницы и лежит на столе боком,
  машина пишет левую и правую страницу за одно задание, между разворотами пауза «Переверните лист тетради».
- Начало письма с любой строки: тап по превью разворота или «страница + строка»; «Следующий — с места окончания».
- Поля страницы: 25 мм у внешнего края, 10 мм от корешка; снизу свободно 5 клеток.
- Текст конспекта без разметки Markdown (###, **, *) и без пустых строк между абзацами.
- Подъём ручки выше и нажим глубже в тетради (страницы разной толщины); настраиваются в «Пульте».
- Телефон: чертёжные шрифты, как на компьютере.

### Changed
- Скорость письма и переездов 8000 мм/мин, ручка по Z 2000 мм/мин (было 2000 и 600).

### Fixed
- «Продолжить с места остановки»: не появляется после обвода границ, отступает назад до подъёма ручки,
  понимает G00/G01, ждёт нового начала листа после перезагрузки платы.
- Подключение к машине, оставшейся на паузе с командами прошлого письма, больше не даёт «Машина не отвечает».
- Телефон: сигнал «смените лист» звучит, когда машина действительно встала.

## [0.1.0] - 2026-11-26

### Added
- **Handwriting fonts with Cyrillic & Kyrgyz support**: 5 built-in professional handwriting fonts from Google Fonts (SIL OFL 1.1) — Bad Script, Marck Script, Caveat, Neucha, Pangolin — covering full Cyrillic and regional letters (e.g., Kyrgyz Ү, Ө, Ң).
- **Live handwriting engine**: Real-time stroke variability, random micro-deviations, and per-glyph alternates to simulate authentic human handwriting on paper.
- **Custom font creation**:
  - **Photo template OCR**: Scan a filled symbol template using Tesseract.js (offline, WASM) to vectorise personal handwriting.
  - **Touch drawing**: Draw glyphs directly on touchscreen/mouse for custom font generation.
  - **TTF import**: Convert standard TrueType (.ttf) fonts into single-stroke plotter-ready glyphs.
- **Drawing & content generators**:
  - Notebook pages: squared (grid) and ruled (lined) layouts with configurable margins.
  - Multi-page documents with automatic `M0` pause for paper change.
  - Mathematical formulas (LaTeX-like input → vector paths).
  - QR codes (via jsQR / custom encoder).
  - Mazes, Sudoku, geometric ornaments, function graphs.
  - SVG import with path optimisation, scaling, and layer separation.
- **CAD module**: Basic 2D CAD with geometric primitives (lines, arcs, circles, polylines), GOST-compliant drawing frames and title blocks, snap/constraint tools.
- **G-code pipeline & printing**:
  - Optimised toolpath generation with pen-up/pen-down (Z-axis / servo) control.
  - Real-time print simulation with time estimation and visual preview.
  - Outline tracing (boundary pass) for alignment verification.
  - Resume-after-pause / resume-after-failure with position recovery.
- **GRBL controller & transport layer**:
  - Web Serial API transport (Chromium browsers: Chrome, Edge, Opera, Yandex).
  - Android USB OTG transport via Java bridge (CH340/CH341, CDC-ACM / FTDI / CP210x).
  - Virtual simulator transport for headless G-code verification.
  - Status parser, streaming buffer, emergency stop (`Esc` / soft reset), real-time override (locked in public edition).
- **Jog panel (manual control)**: X/Y/Z step jog (1/10/50 mm), set work origin (`G10 L20 P1 X0 Y0`), home, unlock (`$X`), pen up/down calibration, axis inversion toggle.
- **Offline-first PWA**: Service Worker (`public/sw.js`) with network-first caching, `manifest.webmanifest` for installability, all fonts/OCR assets bundled for air-gapped operation.
- **Android application (v1.5, versionCode 6)**:
  - Native WebView wrapper (`MainActivity.java`) with USB host permission and device-filter XML.
  - `UsbSerial.java` driver supporting CH340/CH341 (VID 0x1A86) and Arduino CDC-ACM (VID 0x2341, 0x2A03).
  - JS–Java bridges: `window.KalligrafUsb` (serial I/O) and `window.KalligrafNative` (vibration, toast, file pick).
  - Mobile-optimised UI tabs: **Write** (A4 / notebook, voice input, photo OCR, dry-run, outline, resume), **Handwriting** (photo template, finger draw, .ttf/.kfont import), **Jog** (large touch targets, theme, vibration, sound).
  - Fixed baud 115200, hard speed cap 2000 mm/min enforced both in TS (`LOCK_F`) and native transport.
  - Fully offline: no `INTERNET` permission, `allowBackup="false"`, WebView restricted to `app.kalligraf.local`.
- **Testing & quality**: 12 Vitest test suites covering core text/layout, fonts, CAD/math, vision/QR/photoart/SVG, GRBL protocol, mobile components, and locked-edition constraints.
- **Build system**: Vite 5 + TypeScript 5.6 for web (`vite.config.ts`) and mobile (`vite.mobile.config.ts`), font-build script (`scripts/build-fonts.ts`), Gradle-free Android APK builder (`android/build.ps1` using `aapt2`, `javac`, `d8`, `zipalign`, `apksigner`).

### Changed
- N/A (initial release)

### Deprecated
- N/A (initial release)

### Removed
- N/A (initial release)

### Fixed
- N/A (initial release)

### Security
- Public edition locks feed rate at 2000 mm/min (`src/edition.ts`: `LOCKED=true`, `LOCK_F=2000`) to prevent mechanical damage.
- Emergency stop button and `Esc` key immediately send GRBL reset (`0x18`) and clear send buffer.
- Workspace bounds checking rejects jobs exceeding machine limits before streaming.
- Android: no network permission, USB host only, `allowBackup="false"`, WebView host lock to local assets.

[Unreleased]: https://github.com/Atambek07/KaliGraph/compare/v0.1.0...HEAD
[0.1.0]: https://github.com/Atambek07/KaliGraph/releases/tag/v0.1.0