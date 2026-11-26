# features/cad — интерфейс черчения

Панель модуля «Чертёж» (`s.module === 'cad'`): холст `CadView` + левые/правые панели `CadPanels`.
Движок инструментов — `engine.ts` (Zustand-хранилище `CadUi`, 27 инструментов, командная строка).
Чистый доменный слой (модель, операции, DXF, размеры) — в [`../../core/cad/`](../../core/cad/README.md).

## Таблица файлов

| Файл | Роль |
| --- | --- |
| `CadView.tsx` | Холст: SVG-лист с зумом/панорамой, привязки, превью инструмента, след симулятора, позиция ручки, командная строка |
| `CadPanels.tsx` | Левая панель: инструменты (рисование/размеры/правка), тип линии, высота текста, штриховка, сетка, слои. Правая: свойства объекта, импорт/экспорт (DXF/SVG/PNG/PDF), масштаб чертежа, `dimText`, `boldMain` |
| `engine.ts` | Движок: `ToolDef` (шаги `point|points|number|pointOrNumber|text|select|pick|picks`), `onStep/finish/preview`, `repeatFrom`, командная строка (`submitCommand`), выбор (`pickAt`), привязки (`findSnap`), повтор (`pressEnter`) |

---

## Как это работает

### `CadView` — холст
- **Система координат**: мм листа, ось Y вниз, начало — левый верхний угол.
- **Вид**: `ResizeObserver` → `fit = min((w-48)/W, (h-48)/H)`, `k = fit * zoom`, `ox/oy` = центр + `panX/Y`.
- **Клавиатура**:
  - `Space` — панорама (уhalten)
  - `F3` — привязки вкл/выкл
  - `F8` / `Shift` — орто (только горизонталь/вертикаль)
  - `Esc` — отмена инструмента / снять выделение
  - `Enter` — подтвердить шаг / выполнить команду
  - `Delete` — удалить выделенные (без инструмента)
  - Буква/цифра/`@.,<\-;` — фокус в командной строке
- **Мышь**:
  - ЛКМ — выбор объекта / точка инструмента
  - ПКМ / колёсико / `Space` — панорама
  - Рамка: слева направо — целиком попавшие, справа налево — все задетые (`crossing`)
- **Привязки** (`findSnap`): `end|mid|center|quad|int|perp|grid|near` с приоритетом.
  `ortho` (Shift инвертирует) — проекция на ось от `lastPt`.
  Метка привязки (русское название) рисуется у курсора.
- **Отрисовка** (в `g transform="translate(ox,oy) scale(k)"`):
  - Лист: `rect(0,0,W,H)` + фото стола (если `bed`) + разметка (`rulingD`).
  - Рабочее поле: пунктирная синяя рамка `wa` (из профиля: `offsetX/Y`, `workW/H`, `scaleX/Y`, `origin`).
  - Объекты: `entityLines` → `styleLines` (пунктир по `LINE_TYPES`) или `annotate` (размеры/штриховка/текст).
    Цвет = `layer.color` или `#2b2d6e`. Выделение — оранжевый `#ff8a2a`, толще.
  - Призраки инструмента (`preview`) — пунктир оранжевый.
  - Рамка выбора: зелёная (обычная) / синяя (crossing).
  - Курсор ввода точки: оранжевый крест + квадратик.
  - След симулятора: `simTrace.segs` → `fromMachine` → голубая линия.
  - Позиция ручки машины: `wp` → `fromMachine` → оранжевый крест 6px.
- **Командная строка** (внизу):
  - Промпт: `Инструмент: подсказка шага` или `Команда`.
  - История 3 сообщений (`ui.log`).
  - Ввод: координаты (`parseInput`), алиасы команд (`L`, `C`, `PL`…), `U` = undo.

### `CadPanels` — панели
#### Левая (`CadLeft`)
- **Инструменты** (3 группы из `TOOLS` в `engine.ts`):
  - Рисование: Отрезок (L), Полилиния (PL), Прямоугольник (REC), Многоугольник (POL), Окружность (C),
    Дуга 3т (A), Эллипс (EL), Сплайн (SPL), Точка (PO), Текст (T), Штриховка (H).
  - Размеры: Линейный (DLI), Параллельный (DAL), Радиус (DRA), Диаметр (DDI), Угловой (DAN).
  - Правка: Перенести (M), Копировать (CO), Повернуть (RO), Зеркало (MI), Масштаб (SC),
    Подобие (O), Обрезать (TR), Удлинить (EX), Массив (AR), Круговой массив (ARP), Удалить (E).
  Кнопка → `startTool(id)`; активная — оранжевая.
- **Новые объекты**: тип линии (`LINE_TYPES`: main/thin/dashed/center/phantom), высота текста (2.5..14),
  штриховка (угол/шаг), сетка привязок (мм, 0=выкл).
- **Слои**: таблица с радио (текущий), именем, цветом (палитра ручек), видимостью, блокировкой, удалением.
  Новый слой → кнопка `+`.

#### Правая (`CadRight`)
- **1 объект** → `EntityProps` (поля по типу):
  - `line`: начало/конец (X/Y в пользовательских координатах), длина/угол.
  - `circle`/`arc`: центр, радиус/диаметр, для дуги — углы.
  - `ellipse`: центр, полуоси.
  - `pline`/`spline`: кол-во вершин, замкнутая.
  - `point`: координаты.
  - `text`: строка, начало, высота, поворот.
  - `dim`: измеренное значение (с учётом масштаба чертежа), свой текст, кнопки `⌀°±R`.
  - `hatch`: угол, шаг.
  Общие: слой, тип линии (кроме dim/text/hatch).
- **Несколько** → слой + тип линии.
- **Импорт**:
  - DXF: `parseDxf` → авто-масштаб по `SCALES` → `scaleEnt` + `move(25,20)`.
  - SVG: `svgToPaths` → полилинии в текущем слое.
- **Экспорт**:
  - DXF: `exportDxf(cad, H)` — R12, ellipse/spline → полилинии, размеры/штриховка «разбитыми».
  - SVG: группировка по цвету ручки, `viewBox="0 0 W H"`.
  - PNG: canvas 8× (≈200 dpi).
  - PDF: `window.open` + `@page{size:Wmm Hmm;margin:0}` + `onload=print()`.
- **Чертёж**: масштаб (`SCALES`: 1:1 … 10:1), `dimText` (2.5..14), `page` (1..99), `boldMain`.
- **Очистить чертёж** — подтверждение, отменяемо (Ctrl+Z).

### `engine.ts` — движок инструментов
- **`ToolDef`** — 27 инструментов:
  | id | имя | алиасы | группа | шаги | повтор |
  |---|---|---|---|---|---|
  | `line` | Отрезок | L, LINE, О, ОТРЕЗОК | draw | `points` (C=закрыть) | — |
  | `pline` | Полилиния | PL, PLINE | draw | `points` (C=закрыть) | — |
  | `rect` | Прямоугольник | REC, RECTANG, ПР | draw | `point`, `pointOrNumber` (@w,h) | 0 |
  | `polygon` | Многоугольник | POL, POLYGON | draw | `number`(n), `point`(центр), `pointOrNumber`(вершина/радиус) | — |
  | `circle` | Окружность | C, CIRCLE, ОКР | draw | `point`(центр), `pointOrNumber`(радиус) | 0 |
  | `arc` | Дуга (3 т.) | A, ARC, ДУГА | draw | `point`, `point`, `point` | — |
  | `ellipse` | Эллипс | EL, ELLIPSE | draw | `point`(центр), `point`(полуось 1), `pointOrNumber`(полуось 2) | — |
  | `spline` | Сплайн | SPL, SPLINE | draw | `points` (C=закрыть) | — |
  | `point` | Точка | PO, POINT | draw | `point` | 0 |
  | `text` | Текст | T, TEXT, DT, ТЕКСТ | draw | `point`, `text` | 0 |
  | `hatch` | Штриховка | H, HATCH, ШТ | draw | `picks` (фильтр: замкнутый контур) | — |
  | `dim-linear` | Линейный размер | DLI, DIMLINEAR, РАЗМ | dim | `point`, `point`, `point` | 0 |
  | `dim-aligned` | Параллельный размер | DAL, DIMALIGNED | dim | `point`, `point`, `point` | 0 |
  | `dim-radius` | Радиус | DRA, DIMRADIUS | dim | `pick`(circle/arc), `point` | 0 |
  | `dim-diameter` | Диаметр | DDI, DIMDIAMETER | dim | `pick`(circle/arc), `point` | 0 |
  | `dim-angular` | Угловой размер | DAN, DIMANGULAR | dim | `point`(вершина), `point`, `point`, `point` | 0 |
  | `move` | Перенести | M, MOVE, ПЕР | edit | `select`, `point`(база), `point`(куда) | — |
  | `copy` | Копировать | CO, CP, COPY, КОП | edit | `select`, `point`(база), `points`(куда) | — |
  | `rotate` | Повернуть | RO, ROTATE, ПОВ | edit | `select`, `point`(центр), `pointOrNumber`(угол/точка) | — |
  | `mirror` | Зеркало | MI, MIRROR, ЗЕР | edit | `select`, `point`, `point`(ось) | — |
  | `scale` | Масштабировать | SC, SCALE, МАСШ | edit | `select`, `point`(база), `number`(k, def=2) | — |
  | `offset` | Подобие | O, OFFSET, ПОД | edit | `number`(dist, def=lastOffset), `pick`(line/circle/arc/pline/spline/ellipse), `point`(сторона) | 1 |
  | `trim` | Обрезать | TR, TRIM, ОБР | edit | `picks` (участки к удалению) | — |
  | `extend` | Удлинить | EX, EXTEND, УДЛ | edit | `picks` (фильтр: line/незамк. pline) | — |
  | `array` | Прямоугольный массив | AR, ARRAY, МАС | edit | `select`, `number`(ряды), `number`(колонки), `number`(dx), `number`(dy) | — |
  | `array-polar` | Круговой массив | ARP, ARRAYPOLAR | edit | `select`, `point`(центр), `number`(кол-во), `number`(угол, def=360) | — |
  | `erase` | Удалить | E, ERASE, DEL, УД | edit | `select` | — |

- **Шаги** (`StepKind`):
  - `point` — одна точка (щелчок или командная строка).
  - `points` — несколько точек, Enter/пкм = закончить, `C` = закрыть.
  - `number` — число (ввод или дефолт `def()`).
  - `pointOrNumber` — точка или число (радиус, расстояние).
  - `text` — строка текста.
  - `select` — выбор объектов (щелчки/рамка), Enter = подтвердить.
  - `pick` — один объект (с фильтром).
  - `picks` — несколько объектов (с фильтром), Enter = закончить.

- **Хуки**:
  - `onStep(v, i, ctx)` — после шага (например, `line` добавляет отрезок сразу, `copy` создаёт копии на каждом `points`).
  - `finish(v, ctx)` — в конце (создаёт итоговый объект: `pline`, `rect`, `circle`, `dim`, `move`, `rotate`…).
  - `preview(v, cur, ctx)` → `Entity[]` — призраки для текущей позиции курсора.
  - `repeatFrom` — после `finish` вернуться к шагу N (для `rect`, `circle`, `point`, `text`, `offset`, `dim-*`).

- **Состояние `CadUi`** (Zustand):
  `tool`, `values[]`, `step`, `sel[]`, `snaps` (`SnapOpts`), `snapOn`, `orthoOn`, `lt`, `textH`,
  `hatchAngle`, `hatchStep`, `lastOffset`, `log[]`, `lastTool`, `cursor`, `snap`, `lastPt`, `pxPerMM`.

- **Командная строка** (`submitCommand`):
  - Без инструмента: алиас → `startTool`, `U`/`UNDO`/`ОТМ` → `undo()`.
  - В инструменте: `text` → строка; `parseInput` → `point|number|word|error`.
    Слова: `C` (закрыть), алиас команды → переключение инструмента.

---

## Canvas, инструменты, привязки, командная строка — сводка

| Аспект | Реализация |
| --- | --- |
| **Canvas** | SVG в `g transform="translate(ox,oy) scale(k)"`, `k = fit * zoom`, `fit` — вписывание с отступом 24px. `ResizeObserver` + колёсико (зум к курсору) + панорама (Space/ПКМ/колёсико). |
| **Инструменты** | 27 `ToolDef` в `engine.ts`. Пошаговый ввод через `steps[]`. `onStep`/`finish`/`preview`/`repeatFrom`. Выбор инструмента: кнопка слева или алиас в командной строке. |
| **Привязки** | `SnapKind`: `end|mid|center|quad|int|perp|grid|near`. `findSnap(raw, cad, snaps, 12/k, lastPt)` — допуск 12px в мм. Приоритет: end > mid > center > quad > int > perp > grid > near. `ortho` (F8/Shift) — проекция на ось. `grid` — шаг в мм. |
| **Командная строка** | Внизу `CadView`. `parseInput`: `x,y` / `@dx,dy` / `@длина<угол` / слова. История 3 сообщения. `U` = undo. |

---

## Ссылки

- [../../core/cad/README.md](../../core/cad/README.md) — CAD-ядро (`model.ts`, `ops.ts`, `dxf.ts`, `annotate.ts`, `input.ts`)
- [../README.md](../README.md) — все панели features и сквозные сценарии
- [../../ui/README.md](../../ui/README.md) — `SheetView` (используется для предпросмотра листа в других модулях), примитивы управления
- [../../grbl/README.md](../../grbl/README.md) — протокол GRBL (для экспорта в G-код через `printing.ts`)
- [../../tests/README.md](../../tests/README.md) — `cad.test.ts` (дуга 3т, пересечения, привязки, обрезка, DXF round-trip, блоки, ввод координат)