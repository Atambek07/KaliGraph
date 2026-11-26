# Папка `scripts/`

Утилиты сборки, запускаемые вручную или из `package.json`.

---

## `build-fonts.ts` — Сборка встроенных шрифтов

**Назначение**: Конвертирует 5 TTF-шрифтов (лицензия OFL) в однолинейные JSON для Canvas-рендеринга.

**Запуск**:
```bash
npm run build-fonts
# или напрямую:
npx tsx scripts/build-fonts.ts
```

**Что делает**:
1. Читает TTF из `fonts-src/` (5 файлов).
2. Парсит через `parseTtf()` (src/core/ttf.ts).
3. Конвертирует в JSON через `convertFont()` (src/core/fontconvert.ts).
4. Записывает в `src/fonts/<id>.json`.

**Шрифты (5 шт.)**:

| ID | Файл | Название | Автор | Лицензия |
|----|------|----------|-------|----------|
| `hw-badscript` | `badscript/BadScript-Regular.ttf` | Рукописный «Школьный» | Gaslight | OFL 1.1 |
| `hw-marck` | `marckscript/MarckScript-Regular.ttf` | Рукописный «Каллиграфия» | Denis Masharov | OFL 1.1 |
| `hw-caveat` | `caveat/Caveat[wght].ttf` | Рукописный «Быстрый» | Impallari Type | OFL 1.1 |
| `hw-neucha` | `neucha/Neucha.ttf` | Рукописный «Печатный» | Jovanny Lemonad | OFL 1.1 |
| `hw-pangolin` | `pangolin/Pangolin-Regular.ttf` | Рукописный «Аккуратный» | Kevin Burke | OFL 1.1 |

**Выход**: 5 JSON-файлов в `src/fonts/` (~20–50 КБ каждый).

**Важно**: JSON наследует лицензию OFL исходного TTF. Файлы `OFL.txt` из `fonts-src/<font>/` должны сопровождать дистрибутив.

---

## `copy-ocr.mjs` — Копия Tesseract для мобильной сборки

**Назначение**: Кладёт файлы Tesseract.js в `mobile/public/ocr/`, чтобы они попали в APK и работали **офлайн** на Android.

**Запуск**:
```bash
npm run copy-ocr
# или напрямую:
node scripts/copy-ocr.mjs
```

**Копируемые файлы** (3 шт.):

| Источник | Назначение |
|----------|------------|
| `node_modules/tesseract.js/dist/worker.min.js` | Web Worker для распознавания |
| `node_modules/tesseract.js-core/tesseract-core-lstm.wasm.js` | WASM-ядро LSTM |
| `node_modules/@tesseract.js-data/rus/4.0.0_best_int/rus.traineddata.gz` | Русский язык (best) |

**Куда попадают**: `mobile/public/ocr/` → при `npm run build:mobile` копируются в APK.

**Лицензии**:
- `tesseract.js` / `tesseract.js-core` — Apache-2.0
- `tesseract.js-data/rus` — Apache-2.0 (данные Tessdata Best)
- Все файлы можно распространять внутри APK без дополнительных условий.

---

## Добавление новых скриптов

1. Создайте файл в `scripts/` с понятным именем (`kebab-case`).
2. Добавьте `npm` скрипт в `package.json` (раздел `scripts`).
3. Обновите этот `README.md`.
4. Убедитесь, что скрипт идемпотентен (повторный запуск не ломает результат).