# core — чистый доменный слой

Всё, что считает «Каллиграф»: геометрия, шрифты, раскладка текста, генераторы,
оптимизация пути, G-код, QR, SVG, распознавание и CAD. Здесь **нет** React, DOM,
`localStorage` и сетевых вызовов — только чистые функции и типы, поэтому слой
покрыт тестами в [`../tests/`](../tests/README.md) и переиспользуется десктопом
и телефоном.

## Таблица файлов

| Файл | Роль | Ключевые экспорт |
| --- | --- | --- |
| `geometry.ts` | Базовая геометрия: точки, пути, упрощение, сглаживание, обрезка | `Pt`, `Stroke`, `Path`, `BBox`, `dist`, `pathLength`, `bboxOf`, `simplify`, `chaikin`, `Mat`, `applyMat`, `transformPaths`, `densify`, `clipPath`, `dashPath` |
| `font.ts` | Модель однолинейного шрифта, встроенные шрифты, формат `.kfont` | `CAP`, `Glyph`, `GlyphVariant`, `Font`, `parseGlyph`, `builtinFonts`, `KFontFile`, `exportFont`, `importFont`, `missingChars`, `HANDWRITING_SET` |
| `fontData.ts` | Встроенный шрифт в виде компактного описания + наборы символов | `GLYPH_SRC`, `RU_UPPER`, `RU_LOWER`, `KY_EXTRA`, `EN_UPPER`, `EN_LOWER`, `DIGITS`, `PUNCT` |
| `ttf.ts` | Разбор TrueType: контуры глифов | `Contour`, `TtfFont`, `parseTtf` |
| `fontconvert.ts` | Контур TTF → однолинейный шрифт (растеризация и медиана) | `CONVERT_SET`, `rasterize`, `ConvertOptions`, `convertGlyph`, `convertFont` |
| `layout.ts` | Раскладка текста по листам с «оживлением» и формулами | `TextOptions`, `defaultTextOptions`, `Align`, `Margins`, `Sheet`, `HumanizeParams`, `humanizeFromAccuracy`, `LaidOutPage`, `LayoutResult`, `tokenizeParagraph`, `layoutText` |
| `hyphen.ts` | Переносы русских слов | `hyphenPoints`, `splitForWidth` |
| `math.ts` | Разбор и отрисовка формул `$…$` | `MathError`, `parseMath`, `Formula`, `formulaPaths`, `formulaCached` |
| `expr.ts` | Компиляция выражений графиков `y = f(x)` | `compileExpr` |
| `generators.ts` | Генераторы рисунков и разметки | `textPaths`, `maze`, `carveMaze`, `spirograph`, `rose`, `lissajous`, `spiral`, `graph`, `koch`, `tree`, `flow`, `waves`, `mandala`, `kochkorMuyuz`, `markup`, `gostFrame`, `sudoku`, `sudokuGrid`, `GenKind`, `ParamDef`, `GenDef`, `GENERATORS`, `runGenerator` |
| `optimize.ts` | Порядок обхода и слияние штрихов | `OptimizeOptions`, `defaultOptimize`, `travelLength`, `mergeAdjacent`, `nearestNeighbor`, `twoOpt`, `OptimizeReport`, `optimizePaths` |
| `gcode.ts` | Профиль машины, координаты, G-код, время, проверка поля | `MachineProfile`, `PenMode`, `Origin`, `PEN_PRESETS`, `defaultProfile`, `guangkuProfile`, `toWork`, `toMachine`, `fromMachine`, `GcodeJob`, `generateGcode`, `penFeed`, `penTravelZ`, `withPenFeed`, `JobStats`, `estimateJob`, `outOfBounds`, `jobBounds`, `boundsGcode`, `formatDuration` |
| `qr.ts` | Генерация QR-кода без внешних библиотек | `Ecc`, `QrCode`, `encodeQr`, `qrPaths`, `QrDrawOpts`, `rsRemainder`, `formatBits`, `utf8Bytes` |
| `svgparse.ts` | Импорт SVG в пути листа | `parseSvg`, `SvgResult`, `parsePathD`, `parseTransform` |
| `vision.ts` | Распознавание почерка по фото шаблона | `Gray`, `toGray`, `downscale`, `otsu`, `components`, `findMarkers`, `homography`, `applyH`, `warp`, `flatten`, `thin`, `traceSkeleton`, `findMarkers`, `processSheet`, `processCell`, `CellResult`, `SheetResult`, `MarkersNotFound`, `CELL_INSET`, `closing` |
| `photoart.ts` | Фото → рисунок: подготовка и стили | `ArtStyle`, `Prep`, `defaultPrep`, `StyleParams`, `defaultParams`, `STYLES`, `prepare`, `autoLevels`, `clahe`, `canny`, `stipplePoints`, `tspTour`, `twoOptNeighbors`, `photoToPaths`, `heightFor`, `Crop`, `fullCrop`, `rotateGray`, `frameGray` |
| `rng.ts` | Детерминированный случайный поток и шум | `Rng`, `mulberry32`, `signed`, `makeNoise1D`, `makeNoise2D`, `hashString` |
| `template.ts` | Печатаемый шаблон почерка (лист с метками и клетками) | `TPL`, `CELLS_PER_PAGE`, `templateChars`, `cellRect`, `templateSvg`, `printTemplates`, `templatesHtml` |
| `cad/` | CAD-ядро (модель, операции, DXF, размеры) | см. [cad/README.md](cad/README.md) |

## Инварианты

- **Единицы — миллиметры листа.** Никаких пикселей и «условных единиц» в путях и G-коде.
- **Ось Y направлена вниз**, начало — левый верхний угол листа (`geometry.ts`, `model.ts`).
  Исключение — **внутренние координаты шрифта**: базовая линия `y = 0`, высота заглавной
  буквы `CAP = 10`, ось Y **вверх**; на лист их переводит `layout.ts`.
- **`Path = { points: Pt[], color?, layer? }`** — непрерывный проход ручки без подъёма.
  Пустой `points` не должен попадать в результат.
- **Порядок обхода** внутри `Path` значим (это траектория ручки), между `Path` его
  задаёт `optimize.ts`; группы слов и рисунков не должны перемешиваться.
- **Seed-детерминизм.** Все случайные эффекты (лабиринт, судоку, тремор, поле, точечный
  рисунок) берутся из `mulberry32(seed)`/`hashString` — одинаковые настройки дают
  одинаковый результат (`textOpts.seed`, `Params.seed`).
- **Чистые функции.** Ни один файл `core/` не читает часы, сеть и хранилище; единственные
  исключения — мемоизация в `formulaCached` и кэш генераторов на уровне `src/job.ts`.

## Как это работает

### Пайплайн текста

```
Font + TextOptions + Sheet
  → layoutText()            // разбивка на слова, формулы $…$, переносы, «оживление»
  → { pages: [{ paths, groups }], missing, lines, chars, mathErrors }
```

- `TextOptions` описывает кегль, интервалы, выравнивание, поля, красную строку,
  `accuracy` (1..10 → `humanizeFromAccuracy`), наклон строки, `seed`.
- `missing` — символы, которых нет в шрифте: их подбирает `missingChars` (есть fallback-шрифт).
- Готовые пути страницы собирает `buildJob` в [../job.ts](../job.ts).

### Пайплайн рисунков

```
runGenerator(kind, params, font, sheet)
  → Path[]                  // лабиринт, судоку, формула, QR, орнамент, рамка ГОСТ…
GENERATORS[]                // описание параметров для UI (ParamDef)
```

Отдельно: `parseSvg()` — импорт SVG; `photoToPaths()` — стили «фото → рисунок»;
`processSheet()` — распознавание почерка. Оба тяжёлых вызова живут в Web Worker
(`../photoart.worker.ts`, `../vision.worker.ts`).

### Порядок и G-код

```
Path[] → optimizePaths(opt, offset, groups) → порядок обхода + OptimizeReport
       → generateGcode({ sections, sheetH }, prof) → строки G-кода
       → estimateJob / outOfBounds → время и проверка рабочего поля
```

`sections` — это группы путей с `pauseMessage`: пауза `M0` вставляется между листами и
при смене цвета ручки. `boundsGcode` строит программу «обвести рамку с поднятой ручкой».

### G-код, профиль машины, пресеты ручки

- `MachineProfile` — профиль: скорость, поле, начало координат, инверсия/перестановка осей,
  смещение листа, команды «ручка вверх/вниз», паузы, режим стриминга.
- `PEN_PRESETS` — готовые варианты подъёма: `z` (обычный мотор), `zinv` (GUANGKU:
  ось Z наоборот), `servo` (`M3 S…`), `solenoid` (`M3`/`M5`).
- `guangkuProfile()` — рабочие настройки машины друга (поле 210×300, `invertY`).
- **Протокол GRBL (парсер статуса, `ok`/`error`, потоковая отправка, паузы, возобновление)
  живёт в [`../grbl/`](../grbl/README.md)** — `core` только готовит строки.

## Как добавить генератор/шрифт/стиль

1. **Генератор**: напишите чистую функцию `(params, font, sheet) => Path[]` в
   `generators.ts`, добавьте `GenKind` в union, заведите запись в `GENERATORS`
   (заголовок, иконка, значения по умолчанию, `ParamDef[]`) и ветку в `runGenerator`.
   UI «Рисунки» подхватит карточку автоматически.
2. **Шрифт**: внешние шрифты приходят через `importFont` (`.kfont`) или
   `parseTtf` + `convertFont` (`.ttf`); встроенные рукописные собираются скриптом
   `npm run build-fonts` в [`../fonts/`](../fonts/README.md).
3. **Стиль «фото → рисунок»**: добавьте id в `ArtStyle`, параметры в `StyleParams`,
   опишите в `STYLES` и реализуйте ветку в `photoToPaths`.

## Проверка

```bash
npm test                                   # все тесты
npx vitest run src/tests/core.test.ts     # ядро
npx vitest run src/tests/math.test.ts      # формулы
```

Ключевые тесты: `core.test.ts` (шрифт, перенос, раскладка, оптимизация, G-код,
выражения, генераторы, геометрия), `math.test.ts`, `qr.test.ts`, `svg.test.ts`,
`photoart.test.ts`, `vision.test.ts`, `cad.test.ts`.

## Ссылки

- [../../README.md](../../README.md) — общий обзор проекта
- [../README.md](../README.md) — карта frontend-слоя
- [cad/README.md](cad/README.md) — CAD-ядро
- [../grbl/README.md](../grbl/README.md) — протокол GRBL, контроллер и транспорты
- [../fonts/README.md](../fonts/README.md) — сгенерированные шрифты
- [../tests/README.md](../tests/README.md) — тесты
