# tests — автоматизированные тесты (Vitest)

12 тестовых файлов, покрывающие чистый доменный слой (`core/`), CAD, vision, mobile, fonts,
ограничения скорости (locked), математику, GRBL, QR, photoart, SVG, мобильные дополнения.
Тесты запускаются в **Node.js** (нет DOM, нет браузера), детерминированны через фиксированные сиды.

## Таблица файлов

| Файл | Что тестирует | Ключевые проверки |
| --- | --- | --- |
| `core.test.ts` | Ядро: шрифт, перенос, раскладка, оптимизация, G-код, выражения, генераторы, геометрия | РУ/КЫ/EN глифы, переносы слов, раскладка в поля, оптимизация (reorder/twoOpt/merge), G-код (penUp/penDown, коорд.), `compileExpr`, лабиринт/судоку/орнаменты, упрощение/пересечения путей, RNG детерминизм |
| `cad.test.ts` | CAD-ядро (`core/cad/`) | Дуга через 3 точки, пересечения отрезков, привязки (end/mid/center/quad/int/perp), hitTest, обрезка/удлинение, смещение/поворот/зеркало/массивы, размеры с учётом масштаба, штриховка (с отверстием), настоящий пунктир, цвет слоя в путях, DXF round-trip (экспорт→импорт), LWPOLYLINE с bulge, блоки INSERT, разбор ввода координат |
| `vision.test.ts` | Распознавание почерка (`core/vision.ts`) | Серый/бинаризация, компоненты, маркеры, гомография, выпрямление, скелетизация, разбор ячеек, флаги `many/big/small/empty`, `processSheet` на синтетических данных |
| `mobile.test.ts` | Телефонные ограничения скорости (`mobile/limit.ts`) | `limitLine`: F>2000→2000, G0→G1, $J без F→+F2000; `mobileProfile`: скорости ≤2000, useG0ForTravel=false; `limitedTransport`: F срезается на порту; `resumePlan`: backoff=20 до penUp |
| `fonts.test.ts` | Шрифты (`core/font.ts`, форматы) | Встроенные 5 шрифтов: загрузка, наборы символов, export/import round-trip, missingChars, parseGlyph (дуги) |
| `locked.test.ts` | Публичная редакция (`edition.ts`, `LOCKED`) | `GrblController.lineFilter`: ни одна строка не быстрее 2000, G0→G1, realtime `0x91`/`0x93` блокированы |
| `math.test.ts` | Формулы (`core/math.ts`) | `parseMath` / `formulaPaths`: LaTeX-подмножество (дроби, корни, степени, греческие, суммы, интегралы, пределы, скобки, текст), ошибки парсинга, кэш |
| `grbl.test.ts` | Протокол GRBL (`grbl/`) | `parseStatus` (Idle/Run/Hold/Alarm, MPos/WPos/WCO/FS), русские объяснения ошибок/треvog, `$$`/`$I` у симулятора, потоковое письмо с ручкой, пауза `M0`, обрыв связи и `buildResume`, `СТОП` (0x18 + penUp) |
| `qr.test.ts` | QR-код (`core/qr.ts`) | `encodeQr` (версии 1..40, ECC L/M/Q/H), `qrPaths` (модули→штрихи), Reed-Solomon, формат битов, UTF-8 |
| `photoart.test.ts` | Фото → рисунок (`core/photoart.ts`) | `prepare` (autoLevels, CLAHE, Canny), стили: `stipple` (пуанки), `contour` (контуры), `hatch` (штриховка), `single` (одна линия), `portrait` (лицо), TSP (two-opt), `heightFor`, обрезка/поворот |
| `svg.test.ts` | Импорт SVG (`core/svgparse.ts`) | `parseSvg`: path (M/L/C/Q/Z), transform (matrix/translate/scale/rotate), group, rect/circle/ellipse/line/polyline/polygon, стили (stroke/fill/none), viewBox, вложенные группы |
| `mobile-extras.test.ts` | Дополнительные мобильные сценарии | `dryRunLines` (удаляет penDown/M0/G4), `resumePlan` (backoff до penUp, headLen/from), `mobileProfile` (swapPen), `limitedTransport` (F clamp на порту), `recognizePhoto` (мокается), `signal` (вибрация/звук) |

---

## Команды

```bash
# Все тесты
npm test
# или напрямую
npx vitest run

# Отдельный файл
npx vitest run src/tests/core.test.ts
npx vitest run src/tests/cad.test.ts
# ...

# С UI (watch mode)
npx vitest
```

---

## Окружение и принципы

- **Node.js** (текущая LTS), **нет DOM**, **нет браузера** — тесты чистых функций.
- **Детерминизм**: все случайные генераторы используют `mulberry32(seed)` / `hashString` с фиксированными сидами.
  - `layoutText` → `textOpts.seed`
  - Генераторы (`maze`, `sudoku`, `spirograph`…) → `Params.seed`
  - `humanize` → `Rng` из `seed`
  - TSP в `photoart` → `seed`
- **Скорость**: тесты не ждут таймаутов, симулятор GRBL (`SimTransport`) работает с `speed=1000..2000` (мгновенно).
- **Изоляция**: каждый тест создаёт свои объекты, нет глобального состояния (кроме `vi.mock` где нужно).
- **Покрытие**: `npm run coverage` (v8) — отчёт в `coverage/`.

---

## Что НЕ тестируется

- **Реальная машина** — нет CI-стенда с GRBL-платой. Интеграция проверяется вручную.
- **React-компоненты** — нет `@testing-library/react` / JSDOM. UI проверяется визуально и через e2e (Playwright не настроен).
- **Web Workers** (`vision.worker.ts`, `photoart.worker.ts`) — тестируются косвенно через `core/vision.ts` и `core/photoart.ts` (те же функции, но синхронно).
- **Android-мосты** (`KalligrafNative`, `KalligrafUsb`) — мокаются в `mobile-extras.test.ts`.
- **Печать/файловая система** — `downloadText`, `pickFile`, `printHtml` не тестируются (требуют DOM).

---

## Как добавить тест

1. Создайте файл `src/tests/<name>.test.ts` (или добавьте `describe` в существующий, если тема совпадает).
2. Импортируйте только чистые функции из `core/`, `grbl/`, `mobile/`, `features/cad/engine.ts` (через `useCadUi.getState()`).
3. Используйте `describe` / `it` / `expect` из `vitest`.
4. Для геометрии — сравнивайте с `toBeCloseTo` (погрешность 0.01 мм).
5. Для детерминизма — фиксируйте `seed` / `Rng`.
6. Запустите: `npx vitest run src/tests/<name>.test.ts`.

**Пример** (тест нового генератора):
```ts
import { describe, expect, it } from 'vitest';
import { runGenerator, GENERATORS } from '../core/generators';
import { builtinFonts } from '../core/font';

const font = builtinFonts()[0];
const sheet = { w: 210, h: 297 };

describe('генератор «spiral»', () => {
  it('создаёт спираль с заданными витками', () => {
    const paths = runGenerator('spiral', { turns: 3, spacing: 2, lineWidth: 0.35 }, font, sheet);
    expect(paths.length).toBeGreaterThan(0);
    // длина пути ≈ 2π * r_avg * turns
    const totalLen = paths.reduce((s, p) => s + p.points.reduce((a, b, i, arr) => 
      a + (i ? Math.hypot(arr[i][0]-arr[i-1][0], arr[i][1]-arr[i-1][1]) : 0), 0), 0);
    expect(totalLen).toBeCloseTo(2 * Math.PI * 15 * 3, 0); // примерная оценка
  });
  it('детерминирован по seed', () => {
    const a = runGenerator('spiral', { turns: 3, spacing: 2, seed: 42 }, font, sheet);
    const b = runGenerator('spiral', { turns: 3, spacing: 2, seed: 42 }, font, sheet);
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
  });
});
```

---

## Связи

- [../core/README.md](../core/README.md) — доменный слой (что тестируется в `core.test.ts`, `math.test.ts`, `qr.test.ts`…)
- [../core/cad/README.md](../core/cad/README.md) — CAD-ядро (тесты в `cad.test.ts`)
- [../grbl/README.md](../grbl/README.md) — протокол GRBL (тесты в `grbl.test.ts`, `locked.test.ts`)
- [../mobile/README.md](../mobile/README.md) — телефонные ограничения (тесты в `mobile.test.ts`, `mobile-extras.test.ts`)
- [../fonts/README.md](../fonts/README.md) — шрифты (тесты в `fonts.test.ts`)
- [../features/cad/README.md](../features/cad/README.md) — движок инструментов (прямо не тестируется, но `cad.test.ts` покрывает `ops.ts` который он использует)
- [../../package.json](../../package.json) — скрипты: `"test": "vitest run"`, `"coverage": "vitest run --coverage"`