# ui — визуальные примитивы и общие компоненты

Переиспользуемые UI-блоки: `SheetView` (лист бумаги), примитивы управления (`controls.tsx`),
части мастера «Почерк по фото» (`photoParts.tsx`), тема (`styles.css`).
Никакого бизнес-логики — только отображение и взаимодействие.

## Таблица файлов

| Файл | Экспорты | Назначение |
| --- | --- | --- |
| `SheetView.tsx` | `SheetView`, `Props`, `BED`, `boxesFor`, `Thumb` | Холст предпросмотра листа: зум/панель, анимация письма, след симулятора, фото стола, рабочее поле, боксы предметов |
| `controls.tsx` | `Num`, `Slider`, `Sel`, `Txt`, `Check`, `Seg`, `Section`, `Modal`, `downloadText`, `pickFile`, `safeName` | Примитивы форм и диалогов, утилиты файлов |
| `photoParts.tsx` | `CornerEditor`, `CellCard` | Общие части мастера «Почерк по фото» (ПК и телефон) |
| `styles.css` | CSS-переменные `--paper`, `--line`, `--accent`, `--ok`, `--warn`, `--danger`, `--shadow`, `--paper-line`, `--panel`, `--panel-2`, `--muted`, `--ok-soft`, `--accent-soft`, `--warn-soft`, `--danger-soft` | Тема (light/dark), базовые стили панелей, кнопок, полей, модалок, тултипов |

---

## Как это работает

### `SheetView` — лист бумаги в реальном масштабе

**Props** (`Props`):
```ts
interface Props {
  w: number;                    // ширина листа, мм
  h: number;                    // высота листа, мм
  paths: Path[];                // пути письма/рисования
  ruling?: Path[];              // разметка (клетка/линейка/косая/мм)
  bad?: Set<number>;            // индексы путей вне рабочего поля
  profile: MachineProfile;      // профиль машины (для рабочего поля и fromMachine)
  showWork?: boolean;           // показывать рабочее поле (default true)
  travel?: boolean;             // показывать холостые переезды (пунктир)
  anim?: { order: Path[]; t: number } | null; // анимация: порядок путей + прогресс 0..1
  boxes?: SheetItemBox[];       // рамки предметов для перетаскивания
  selected?: string | null;     // id выбранного предмета
  onSelect?: (id: string|null) => void;
  onMoveItem?: (id, dx, dy) => void; // dx/dy в мм
  showSim?: boolean;            // след симулятора
  bed?: { x: number; y: number } | null; // где на столе (см) левый нижний угол листа
}
```

**BED** — выпрямленное фото стола GUANGKU:
- Разрешение: **40 px/см**.
- Шкала стола: **X −1.5…20.5 см**, **Y −1.5…29.5 см** (видно на фото).
- В `SheetView` рисуется как `<image>` под листом (лист становится полупрозрачным `opacity: 0.6`).
- Позиционирование: `x = (BED.x0 - bed.x) * 10`, `y = h - (BED.y1 - bed.y) * 10`,
  `width = (BED.x1 - BED.x0) * 10`, `height = (BED.y1 - BED.y0) * 10`.

**Вид (зум/панель)**:
- `ResizeObserver` на обёртке → `fit = min((w-60)/W, (h-60)/H)`.
- `k = max(0.1, fit) * zoom`, `ox = (size.w - W*k)/2 + panX`, `oy = (size.h - H*k)/2 + panY`.
- Колёсико: зум к курсору (фактор 1.15), клавиши `+/-` → событие `kg-zoom`.
- Панорама: `Space` / ПКМ / средняя кнопка / тач (drag).
- Панель инструментов (правый верх): `−` / `100%` / `+` / `⛶` (сброс).

**Анимация письма** (`anim`):
- `anim.order` — пути в порядке обхода (из `optimizePaths`).
- `anim.t` — доля пройденной длины (0..1).
- Предрасчёт: `lens[]` (длина каждого пути + переезд к нему), `total`.
- На каждом кадре: набираем `done[]` пока `left >= lens[i]`, текущий путь режем пропорционально `left`.
- Рисуется: все пути серыми (`opacity: 0.13`) + `animDone` синим (`strokeWidth * 1.15`) +
  круг ручки (заливка акцентом, если ручка внизу).

**Хвосты и рабочее поле**:
- `travel` (показать переезды): серый пунктир между путями.
- `showWork`: синяя пунктирная рамка `wa` (рабочее поле из профиля) + кружок начала координат.

**След симулятора** (`showSim`):
- `simTrace.segs` (до 200 000 отрезков) → `fromMachine(a, profile, h)` → голубая линия.

**Позиция ручки машины**:
- `ctl.status.wpos` → `fromMachine([x,y], profile, h)` → оранжевый крест 6px.

**Боксы предметов** (`boxes` + `onMoveItem`):
- `boxesFor(items)` — `bboxOf` каждого `ArtItem.paths` → `{id, x, y, w, h}`.
- На SVG: `rect` с `data-item=id`, `cursor: move`, выделение — акцентная рамка.
- Drag: `onPointerDown` → `onMoveItem(id, dx, dy)` (dx/dy в мм через `k`).

**Пути вне поля** (`bad`):
- Красная линия (`strokeWidth * 1.6`), индексы из `prepared.bad`.

**Разметка** (`ruling`):
- `toSvgD(ruling)` → цвет `var(--paper-line)`, тонкая линия.

---

### `controls.tsx` — примитивы форм

Все компоненты — `<label className="field">` (кроме `Seg`, `Section`, `Modal`).

| Компонент | Props | Особенности |
| --- | --- | --- |
| `Num` | `label`, `value`, `onChange(v)`, `min?`, `max?`, `step?`, `title?` | `input[type=number]`, запятая → точка, кламп min/max, `onBlur` восстанавливает точное значение |
| `Slider` | `label`, `value`, `onChange`, `min`, `max`, `step?`, `fmt?(v):string`, `title?` | `input[type=range]`, подпись значения через `<em>` |
| `Sel<T>` | `label`, `value:T`, `onChange`, `options: [T,string][]`, `title?` | `<select>` |
| `Txt` | `label`, `value`, `onChange`, `placeholder?`, `mono?` | `<input type=text>`, `mono` → `font-family: ui-monospace, monospace` |
| `Check` | `label`, `value`, `onChange`, `title?` | `<label className="check"><input type=checkbox>{label}</label>` |
| `Seg<T>` | `value:T`, `onChange`, `options: [T, ReactNode, string][]` | Сегментированные кнопки (`role="radiogroup"`), иконки Lucide, `aria-label` = title |
| `Section` | `title?`, `children`, `right?` | `<div className="section"><h3>{title}{right}</h3>{children}</div>` |
| `Modal` | `title`, `onClose`, `children`, `footer?`, `wide?` | Портал в `document.body` (через CSS `.modal-back` фиксирован). `Escape` / клик по фону = закрыть. `wide` → `width: min(820px, 100%)`. `role="dialog" aria-modal="true"` |

**Утилиты**:
- `downloadText(name, text, type='text/plain')` — создаёт Blob, `<a download>`, клик, revoke через 2 с.
- `pickFile(accept)` — `Promise<File|null>`, создаёт скрытый `<input type=file accept>`, клик.
- `safeName(s)` — заменяет `[\\/:*?"<>|]` на `_`, обрезает до 60 символов.

---

### `photoParts.tsx` — части мастера «Почерк по фото»

Используются и в `features/PhotoFont.tsx` (ПК), и в `mobile/FontsTab.tsx` (телефон).

#### `CornerEditor` — правка 4 углов меток
```ts
CornerEditor({ url, w, h, corners: Pt[], onChange(c: Pt[]): void })
```
- `useRotatedUrl` (в `CropEditor`) не используется — здесь фото уже ориентировано.
- SVG `viewBox="0 0 w h"`, фото как `<image>`.
- 4 ручки: `circle` (R = max(w,h)/60) + номер 1..4.
- Drag: `onPointerDown` на ручке → `onPointerMove` → `toImg(e)` (экран → координаты фото через `getScreenCTM().inverse()`) → `onChange`.
- Полигон углов: полупрозрачная заливка + обводка `#4dabf7`.

#### `CellCard` — клетка шаблона с распознанной буквой
```ts
CellCard({ c: CellResult, S: number, on: boolean, onClick(): void })
```
- `CellResult` (из `core/vision.ts`): `char`, `index`, `strokes[][]`, `flags[]`, `crop[]`, `cropSize`, `shift`, `pxPerMM`.
- Canvas `n×n` (`cropSize`): отрисовка `crop` (серый) + синяя базовая линия (`TPL.base - CELL_INSET`) + красные штрихи (`strokes` через преобразование `P`).
- CSS-классы: `empty` (нет штрихов), `warn` (флаги `many/small/big`), `ok` (хорошо), `on` (выбрана).
- Кнопка: `onClick` переключает `on`, `title` = буква + расшифровка флагов.

---

### `styles.css` — тема и базовые стили

**CSS-переменные** (на `:root` и `[data-theme="dark"]`):

| Переменная | Light | Dark | Назначение |
| --- | --- | --- | --- |
| `--bg` | `#f2f4f8` | `#1a1c23` | Фон страницы |
| `--panel` | `#fff` | `#232631` | Фон панелей/карточек |
| `--panel-2` | `#f8f9fc` | `#2a2e3b` | Вторичный фон (подзаголовки) |
| `--paper` | `#fffdf6` | `#2d2a22` | Фон листа в `SheetView` |
| `--paper-line` | `#e8e4d0` | `#4a4638` | Цвет разметки |
| `--text` | `#1e2028` | `#e8e9ee` | Основной текст |
| `--muted` | `#6b7280` | `#9aa3b2` | Подписи, хинты |
| `--line` | `#d0d5dd` | `#3a3f4e` | Границы, разделители |
| `--accent` | `#2b2d6e` | `#7c8cff` | Основной акцент (кнопки primary, ручка) |
| `--accent-soft` | `#e8e9fa` | `#2d3250` | Фон активных сегментов/чипов |
| `--ok` | `#1c7d32` | `#4ade80` | Успех |
| `--ok-soft` | `#e6f4e8` | `#1a3a20` |
| `--warn` | `#e8a000` | `#ffd43b` | Предупреждение |
| `--warn-soft` | `#fff4e0` | `#3d3400` |
| `--danger` | `#e03131` | `#ff6b6b` | Ошибка, запрет печати |
| `--danger-soft` | `#fde8e8` | `#3d1a1a` |
| `--shadow` | `0 2px 8px rgba(0,0,0,.08)` | `0 2px 12px rgba(0,0,0,.4)` | Тень карточек/модалок |
| `--radius` | `10px` | `10px` | Скругление |
| `--btn-h` | `36px` | `36px` | Высота кнопки |
| `--font` | `system-ui, -apple-system, …` | `system-ui, …` | Шрифт интерфейса |
| `--mono` | `ui-monospace, monospace` | `ui-monospace, monospace` | Моноширинный (G-код, координаты) |

**Ключевые классы**:
- `.section` — карточка с `padding: 16px`, `border-radius: var(--radius)`, `background: var(--panel)`, `border: 1px solid var(--line)`.
- `.field` — `display: grid`, `gap: 6px`, `label > span` (подпись) + `input/select`.
- `.btn` — `height: var(--btn-h)`, `padding: 0 14px`, `border-radius: 8px`, `font-weight: 600`.
  `.btn.primary` — `background: var(--accent)`, `color: white`.
  `.btn.ghost` — прозрачный фон, `color: var(--text)`.
  `.btn.danger` — `background: var(--danger)`.
  `.btn.small` — `height: 30px`, `padding: 0 10px`, `font-size: 0.85rem`.
  `.btn.icon` — квадратная, только иконка.
- `.seg` — `display: flex`, `gap: 4px`, `button` с `border-radius: 6px`, `.on` → `background: var(--accent-soft)`, `color: var(--accent)`.
- `.modal-back` — `fixed inset-0`, `background: rgba(0,0,0,.45)`, `backdrop-filter: blur(2px)`, `z-index: 100`.
- `.modal` — `background: var(--panel)`, `max-height: 90vh`, `overflow: auto`, `box-shadow: var(--shadow)`.
- `.console` — `font-family: var(--mono)`, `font-size: 0.8rem`, `background: #111`, `color: #8fef8f`, `.tx` (отправлено) — `color: #ffd43b`.
- `.hint` — `color: var(--muted)`, `font-size: 0.85rem`.
- `.err-box` / `.warn-box` / `.ok-box` — цветные блоки с иконкой.
- `.grid2` / `.grid4` — `display: grid`, `gap: 10px`, `grid-template-columns: 1fr 1fr` / `repeat(4, 1fr)`.
- `.btn-row` — `display: flex`, `gap: 8px`, `flex-wrap: wrap`.
- `.m-app`, `.m-top`, `.m-pult`, `.m-sheet`, `.m-btn`, `.m-tabs` — мобильные стили (см. `mobile/mobile.css`).

---

## Ссылки

- [../README.md](../README.md) — карта frontend-слоя, модули и панели
- [../features/README.md](../features/README.md) — панели и сценарии (используют `SheetView`, `controls`, `photoParts`)
- [../core/README.md](../core/README.md) — доменный слой (пути, шрифты, G-код)
- [../machine.ts](../machine.ts) — `useMachine`, `simTrace` (для `SheetView`)
- [../core/gcode.ts](../core/gcode.ts) — `MachineProfile`, `fromMachine` (рабочее поле, позиция ручки)
- [../assets/README.md](../assets/README.md) — `guangku-bed.jpg` (фото стола для `SheetView`)
- [../mobile/mobile.css](../mobile/mobile.css) — мобильная тема (расширяет `styles.css`)