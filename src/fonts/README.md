# fonts — сгенерированные почерки (JSON)

5 встроенных рукописных шрифта в формате `.kfont` (JSON), готовые к использованию.
**Не редактируйте файлы вручную** — они собираются скриптом `npm run build-fonts`
из исходных TTF в `fonts-src/`.

## Таблица файлов

| Файл | Шрифт | Автор / Лицензия |
| --- | --- | --- |
| `hw-badscript.json` | Bad Script | Gaslight / **OFL 1.1** |
| `hw-marck.json` | Marck Script | Denis Masharov / **OFL 1.1** |
| `hw-caveat.json` | Caveat | Pablo Impallari / **OFL 1.1** |
| `hw-neucha.json` | Neucha | Jovanny Lemonad / **OFL 1.1** |
| `hw-pangolin.json` | Pangolin | Claire Fischer / **OFL 1.1** |

Все лицензии — **SIL Open Font License 1.1** (можно свободно использовать, модифицировать, распространять,
в том числе коммерчески, с сохранением лицензии).

---

## Формат JSON (`.kfont`)

```ts
interface Font {
  id: string;                    // 'hw-badscript', 'u-abc123' (свои)
  name: string;                  // отображаемое имя
  author?: string;               // автор
  license: string;               // лицензия
  createdAt: number;             // timestamp (свои шрифты)
  glyphs: Record<string, Glyph>; // ключ — символ (одна кодовая точка)
}

interface Glyph {
  variants: GlyphVariant[];      // ≥1 вариант для «живого» почерка
}

interface GlyphVariant {
  advance: number;               // ширина глифа в единицах шрифта (см. ниже)
  strokes: Pt[][];               // штрихи: массив точек [x, y]
}
```

### Единицы шрифта (font units)

- **Базовая линия** — `y = 0`.
- **Высота заглавной буквы (CAP)** — **10 единиц** (константа `CAP = 10` в `core/font.ts`).
- **Ось Y направлена вверх** (в отличие от листа, где Y вниз).
- Типичный диапазон: `x ∈ [-2, 16]`, `y ∈ [-5, 14]` (хвосты до −3, заглавные до 10, строчные до 7).
- `advance` — горизонтальный сдвиг после глифа (обычно `maxX - minX + 0.9` для пробела между буквами).
- Пробел (`' '`): `advance = 4`, `strokes = []`.

### Варианты для «живого» почерка

Каждый глиф может иметь несколько `variants`. При раскладке (`layoutText`) для каждого вхождения символа
случайно выбирается один из вариантов (через `mulberry32(seed)` — детерминированно по `textOpts.seed`).
Это создаёт эффект естественного почерка: буквы чуть отличаются друг от друга.

**Пример** (фрагмент `hw-caveat.json`, буква «А» с 3 вариантами):
```json
"А": {
  "variants": [
    { "advance": 7.2, "strokes": [[[0,0],[2,10],[4,0]], [[1,5],[3,5]]] },
    { "advance": 7.1, "strokes": [[[0.2,0],[2.1,10.1],[3.9,0.1]], [[1.1,5],[2.9,5]]] },
    { "advance": 7.3, "strokes": [[[0,0.1],[2,9.9],[4,0]], [[1,5.1],[3,4.9]]] }
  ]
}
```

---

## Автор / Лицензия (таблица)

| Файл | `name` в JSON | `author` | `license` | Источник (Google Fonts) |
| --- | --- | --- | --- | --- |
| `hw-badscript.json` | Рукописный «Школьный» (Bad Script) | Gaslight | SIL OFL 1.1 | Bad Script |
| `hw-marck.json` | Рукописный «Марк» (Marck Script) | Denis Masharov | SIL OFL 1.1 | Marck Script |
| `hw-caveat.json` | Рукописный «Кавьят» (Caveat) | Pablo Impallari | SIL OFL 1.1 | Caveat |
| `hw-neucha.json` | Рукописный «Ньюча» (Neucha) | Jovanny Lemonad | SIL OFL 1.1 | Neucha |
| `hw-pangolin.json` | Рукописный «Панголин» (Pangolin) | Claire Fischer | SIL OFL 1.1 | Pangolin |

Все шрифты — **однолинейные** (single-stroke): контуры TTF преобразованы в средние линии
через растеризацию и медианную ось (`core/fontconvert.ts`). Ручка проходит по середине штриха,
без двойной обводки.

---

## Как добавить новый встроенный почерк

1. Положите исходный `.ttf` / `.otf` в `fonts-src/` (создайте папку, если нет).
2. Добавьте запись в `scripts/build-fonts.mjs` (массив `FONTS`):
   ```js
   { id: 'hw-newfont', src: 'fonts-src/NewFont-Regular.ttf', name: 'Рукописный «Новый»', author: 'Author Name', license: 'SIL OFL 1.1' }
   ```
3. Запустите:
   ```bash
   npm run build-fonts
   ```
   Скрипт:
   - `parseTtf` → контуры глифов.
   - `convertFont` (rasterize + медианная ось) → однолинейные штрихи.
   - Фильтрует набор `HANDWRITING_SET` (русский, кыргызский, английский, цифры, знаки).
   - Сохраняет `src/fonts/hw-newfont.json`.
4. Пересоберите проект: `npm run build`.

**Важно**: встроенные шрифты имеют `id` с префиксом `hw-`. Свои шрифты пользователей получают префикс `u-`
(генерируется в `FontsPanel` / `FontsTab` через `uid()`).

---

## Использование в коде

```ts
import { builtinFonts, allFonts, importFont, exportFont, findFont } from '../core/font';
import { useApp } from '../store';

// Все встроенные + пользовательские
const fonts = allFonts(userFonts); // → Font[]

// Найти по id
const font = findFont(fontId, userFonts);

// Импорт .kfont (из файла)
const font = importFont(JSON.parse(text));

// Экспорт в .kfont
const json = JSON.stringify(exportFont(font));
downloadText('my-font.kfont', json, 'application/json');
```

В `store.ts`:
- `userFonts: Font[]` — сохраняется в `localStorage['kalligraf:v1']`.
- `doc.fontId` — выбранный шрифт для текущего документа.
- `editingFont` / `editingChar` — UI редактирования глифов (`GlyphCreator`).

---

## Проверка

```bash
npm run build-fonts   # генерация JSON из fonts-src/
npm test              # fonts.test.ts: проверка формата, экспорт/импорт, набор символов
```

Тест `src/tests/fonts.test.ts` проверяет:
- Все 5 встроенных шрифтов загружаются и имеют `glyphs` для `HANDWRITING_SET`.
- `exportFont` / `importFont` — round-trip сохраняет штрихи.
- `missingChars` — корректно находит отсутствующие глифы.

---

## Ссылки

- [../core/font.ts](../core/font.ts) — модель `Font`, `Glyph`, `GlyphVariant`, `CAP=10`, `builtinFonts`, `importFont`, `exportFont`, `parseGlyph`, `missingChars`, `HANDWRITING_SET`
- [../core/fontconvert.ts](../core/fontconvert.ts) — `convertFont` (TTF → однолинейный), `rasterize`, `ConvertOptions`
- [../core/fontData.ts](../core/fontData.ts) — `GLYPH_SRC` (компактное описание встроенного шрифта), наборы символов `RU_UPPER`…
- [../core/layout.ts](../core/layout.ts) — `layoutText` (использует variants для «живого» почерка)
- [../features/FontsPanel.tsx](../features/FontsPanel.tsx) — UI: карточки, импорт, `GlyphCreator`, `PhotoFont`
- [../mobile/FontsTab.tsx](../mobile/FontsTab.tsx) — телефон: по фото, пальцем, импорт, сохранение файла
- [../scripts/build-fonts.mjs](../scripts/build-fonts.mjs) — скрипт сборки (запускать после добавления TTF в `fonts-src/`)