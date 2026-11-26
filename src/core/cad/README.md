# core/cad — CAD-ядро

Модель чертежа, операции правки и привязок, размеры по ГОСТ и обмен с DXF.
Чистый слой без DOM: объекты хранятся в миллиметрах листа и превращаются в `Path[]`
для ручки. Интерфейс черчения живёт отдельно — в [`../../features/cad/`](../../features/cad/README.md).

## Таблица файлов

| Файл | Роль | Ключевые экспорт |
| --- | --- | --- |
| `model.ts` | Модель чертежа и превращение объектов в пути | `Entity`, `EntityOf`, `CadDoc`, `Layer`, `LineType`, `LINE_TYPES`, `DimKind`, `defaultCad`, `TAU`, `normAngle`, `polar`, `angleOf`, `circleFrom3`, `arcFrom3`, `arcPoints`, `splinePoints`, `ellipsePoints`, `shapeOf`, `styleLines`, `offsetPolyline`, `cadToPaths`, `bboxOfEntity` |
| `ops.ts` | Выбор, привязки, правка и измерение объектов | `newId`, `hitTest`, `entitiesInBox`, `intersections`, `segSeg`, `distToEntity`, `outline`, `SnapKind`, `SnapOpts`, `defaultSnaps`, `keyPoints`, `findSnap`, `transform`, `move`, `rotate`, `scaleEnt`, `mirror`, `arrayRect`, `arrayPolar`, `offsetEntity`, `trimEntity`, `extendEntity`, `closedBoundary`, `measureEntity` |
| `dxf.ts` | Импорт и экспорт DXF | `parseDxf`, `DxfImport`, `exportDxf` |
| `annotate.ts` | Размеры, подписи и штриховка (рисуются вместо контура) | `annotate`, `dimLines`, `dimValue`, `formatValue`, `hatchLines`, `textLines`, `textWidth` |
| `input.ts` | Разбор ввода координат и служебные пересчёты | `parseInput`, `Parsed`, `toUser`, `fromUser`, `along`, `ortho` |

## Модель: `model.ts`

### Типы объектов

Фактический union `Entity` (каждый объект несёт `id`, `layer`, `lt`):

| `t` | Содержимое |
| --- | --- |
| `line` | отрезок `a → b` |
| `pline` | полилиния `pts` + флаг `closed` (в прямоугольнике, многоугольнике и рамке — она) |
| `circle` | окружность `c`, `r` |
| `arc` | дуга `c`, `r`, `a0` → `a1` (`a1 > a0`) |
| `ellipse` | эллипс `c`, `rx`, `ry`, поворот `rot` |
| `spline` | сплайн Катмулла–Рома по `pts` + `closed` |
| `point` | точка `p` |
| `text` | подпись `text`, высота `h`, поворот `rot`, точка `p` — левый край базовой линии |
| `dim` | размер: `kind` (DimKind), точки `p1…p4`, свой `text?` |
| `hatch` | штриховка области `pts` с «островами» `holes?`, угол и шаг |

`DimKind = 'linear' | 'aligned' | 'radius' | 'diameter' | 'angular'`.

### `CadDoc`

`{ entities, layers, currentLayer, page, scale, dimText, boldMain }`:

- `layers[]` — `{ id, name, color, visible, locked }`; цвет слоя = цвет ручки,
  `visible: false` — объект не печатается и не показывается.
- `page` — номер листа документа (0-based), на котором живёт чертёж.
- `scale` — масштаб чертежа: `1` — 1:1, `0.5` — 1:2; влияет только на **размерные числа**
  (отрезок 50 мм при 1:2 подписывается «100»).
- `dimText` — высота размерных чисел (ГОСТ: 3,5 мм), `boldMain` — основная линия
  двойным проходом.
- `defaultCad()` — старт: слои «Основной», «Осевые», «Размеры».

### Типы линий (ГОСТ 2.303)

`LineType = 'main' | 'thin' | 'dashed' | 'center' | 'phantom'`, у каждого — паттерн
пунктира в `LINE_TYPES[l].dash`. Пунктир разбивается на реальные разрывы `dashPath`,
поэтому ручка действительно поднимается. `boldMain` добавляет второй проход
(`offsetPolyline(l, 0.25, false)`) — имитация жирной основной линии.

### Система координат

- Миллиметры листа, **ось Y вниз**, начало — левый верхний угол листа.
- Углы — в радианах **в координатах листа**: рост угла = по часовой стрелке на экране.
  Поэтому в DXF (ось Y вверх) при импорте углы инвертируются, а `y_лист = H − y_dxf`.
- Вспомогательное: `TAU`, `normAngle`, `polar(c, r, a)`, `angleOf(c, p)`,
  `circleFrom3`, `arcFrom3` (дуга через начало, точку и конец); дуги разбиваются на
  отрезки с допуском хорды 0,02 мм.

## Как это работает

### `ops.ts` — выбор, привязки, правка

- **Выбор**: `hitTest(p, cad, tol, filter?)` — ближайший объект в радиусе (толщина
  в пикселях превращается в мм через масштаб вида), `entitiesInBox(cad, a, b, crossing)` —
  рамкой: слева направо только целиком попавшие, справа налево все задетые.
- **Пересечения**: `segSeg` + `intersections` — нужны для привязки `int` и обрезки.
- **Привязки**: `SnapKind = 'end' | 'mid' | 'center' | 'quad' | 'int' | 'perp' | 'grid' | 'near'`.
  `keyPoints(e, opts)` собирает кандидатов по объекту, `findSnap(cur, cad, opts, tol, from?)`
  выбирает ближайший с учётом приоритета и нормали от `from`. `SnapOpts` хранит,
  какие привязки включены, `grid` — шаг сетки (0 — выкл.).
- **Правка**: `transform(e, f, rot, mirror, scale)` — общий случай, а поверх
  `move`, `rotate`, `scaleEnt`, `mirror`; `arrayRect`/`arrayPolar` — массивы;
  `offsetEntity` — параллельное смещение; `trimEntity`/`extendEntity` — обрезка
  и удлинение до границы; `closedBoundary` — замкнутый контур области;
  `measureEntity` — длина/радиус/угол для размеров.

### `annotate.ts` — размеры и подписи

`annotate(e, cad)` возвращает набор ломаных для объектов `dim`, `text`, `hatch`
(то есть штриховка и размеры **не** идут через `shapeOf`). `dimLines` строит линии
размера со стрелками с учётом `cad.scale`, `dimValue` считает и подписывает величину,
`formatValue` нормализует формат (например `⌀`, углы), `hatchLines` заливает область
штрихами с учётом «островов».

### `dxf.ts` — обмен

- **Импорт** `parseDxf(text, layerId)` → `{ entities, skipped, bbox }`.
  Поддерживаются: `LINE`, `POINT`, `CIRCLE`, `ARC`, `ELLIPSE`, `LWPOLYLINE` и `POLYLINE`
  (включая выпуклости `bulge`), `SPLINE` (контрольные точки или узловой NURBS —
  аппроксимация де Бура), `TEXT`, `MTEXT`, `INSERT` (блоки, глубина вложенности ≤ 4).
  Тип линии DXF (DASHED/CENTER/PHANTOM…) отображается на `LineType`.
  Всё остальное попадает в `skipped` со счётчиком и показывается пользователю.
- **Экспорт** `exportDxf(cad, sheetH)` — DXF R12 (`AC1009`), открывается в AutoCAD,
  КОМПАС-3D, LibreCAD, Inkscape. `ellipse`/`spline` выгружаются как полилинии,
  размеры и штриховка — «разбитыми» на линии (как после `EXPLODE`), цвет слоя
  переводится в индексы ACI.

## Как добавить сущность/инструмент

1. **Сущность**: расширьте union `Entity` в `model.ts`, добавьте ветку в `shapeOf`
   (контур для привязок и пересечений) и при необходимости в `annotate` (если объект
   рисуется не контуром), в `dxf.ts` (импорт/экспорт) и в `bboxOfEntity`.
2. **Инструмент**: это уже UI-слой — см. [../../features/cad/README.md](../../features/cad/README.md):
   `ToolDef` в `engine.ts` со списком `steps`, `finish`, `preview`.
3. **Операция**: чистая функция в `ops.ts`, принимающая `Entity` + `CadDoc` и
   возвращающая новые объекты (удалённые/добавленные), без мутаций входа.

## Тесты

`../tests/cad.test.ts` покрывает: дугу через 3 точки, пересечения, привязки
(конец/середина/центр/пересечение), попадание, обрезку и удлинение, смещение/поворот/
зеркало/массивы, размеры с учётом масштаба, штриховку (в т.ч. с отверстием),
настоящий пунктир, цвет слоя в путях, экспорт → импорт DXF, `LWPOLYLINE` с выпуклостью
и блоки, разбор ввода координат (абсолютные, относительные, полярные).

```bash
npx vitest run src/tests/cad.test.ts
```

## Ссылки

- [../../../README.md](../../../README.md) — общий обзор проекта
- [../../README.md](../../README.md) — карта frontend-слоя
- [../README.md](../README.md) — доменный слой
- [../../features/cad/README.md](../../features/cad/README.md) — интерфейс черчения
- [../../tests/README.md](../../tests/README.md) — тесты
