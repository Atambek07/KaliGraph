# features — панели интерфейса и сквозные сценарии

Пользовательские экраны десктопной версии: 7 модулей навигации, по 1–2 панели на модуль,
общие модалки (`Wizard`, `PhotoFont`, `PhotoArt`, `CropEditor`, `PenHeight`, `ControlPanel` — пульт).
Каждая панель — чистый React-компонент, читающий/пишущий Zustand-хранилище (`../store.ts`)
и вызывающий чистый доменный слой (`../core/`, `../job.ts`, `../printing.ts`, `../actions.ts`).

## Таблица файлов

| Файл | Роль | Модуль (`s.module`) | Панель |
| --- | --- | --- | --- |
| `TextPanel.tsx` | Текст: редактор, шрифт, поля, выравнивание, разметка, «живой» почерк, формат листа | `text` | `TextLeft` (левая), `TextRight` (правая) |
| `FontsPanel.tsx` | Мои почерки: карточки, импорт `.kfont/.ttf`, создание на экране, **почерк по фото** (`PhotoFont`) | `fonts` | `FontsLeft` (сетка букв), `FontsRight` (список), центр — `GlyphCreator` |
| `ArtPanel.tsx` | Рисунки: генераторы (лабиринт, судоку, формулы, QR, орнаменты…), импорт SVG, подпись, **фото → рисунок** (`PhotoArt`) | `art` | центр — `SheetView` (выбор/перетаскивание), `ArtRight` (правка параметров) |
| `PrintPanel.tsx` | Печать: статистика, проверка поля, оптимизация, «Писать», обводка границ, анимация, продолжение после обрыва, G-код | `print` | `PrintRight` (правая) |
| `ControlPanel.tsx` | Пульт: джог XYZ, ручка вверх/вниз, начальная точка, консоль GRBL, настройки платы (`$$`) | `control` | `ControlRight` (правая) |
| `SettingsPanel.tsx` | Настройки: язык/тема, профили машины, ручка, скорость, поле/оси, резервная копия/сброс | `settings` | `SettingsRight` (правая) |
| `Wizard.tsx` | Мастер настройки машины: USB/симулятор → прошивка → ручка → оси/масштаб → скорость (скрыт в LOCKED) | — | модалка поверх центра |
| `SpeedPanel.tsx` | Виджет скорости (пресеты, ползунки, доля времени на подъём ручки, совет «ход 2 мм») | — | встраивается в `TextRight`, `PrintRight`, `SettingsRight` |
| `PhotoFont.tsx` | Мастер «Почерк по фото»: шаблон → фото → распознавание (Worker) → правка углов → проверка клеток → сохранение в шрифт | — | модалка (из `FontsPanel`) |
| `PhotoArt.tsx` | «Фото → рисунок»: стили (портрет, контуры, штриховка, точки, одна линия), подготовка фото, обрезка/поворот, предпросмотр времени | — | модалка (из `ArtPanel`) |
| `CropEditor.tsx` | Обрезка фото: рамка с 4 угловыми ручками, сетка третей, работает поверх повёрнутого кадра | — | используется в `PhotoArt` и `PhotoFont` (углы) |
| `PenHeight.tsx` | «Высота ручки» (подбор Z «пишет»/«поднята», тест 2 см) и «Начало листа» (offsetX/Y в см) | — | встраивается в `ControlRight` и `PrintRight` |
| `cad/CadView.tsx` | Холст черчения: зум/панель, сетка, привязки, превью инструмента, командная строка | `cad` | центр |
| `cad/CadPanels.tsx` | Левая: инструменты (рисование/размеры/правка), привязки, слои. Правая: свойства выбранного, импорт/экспорт DXF/SVG/PNG/PDF, масштаб чертежа | `cad` | `CadLeft`, `CadRight` |
| `cad/engine.ts` | Движок инструментов: `ToolDef` (шаги `point|points|number|text|select|pick|picks`), `onStep/finish/preview`, командная строка, выбор, привязки, повтор команд | `cad` | используется `CadView`, `CadPanels` |

---

## Как это работает (по панелям)

### `TextPanel` — модуль «Текст»
- **Левая** (`TextLeft`): `textarea` с `onChange → setDoc({ merge: true })` (не плодит undo < 800 мс).
  Кнопки: вставить дату, формулу `$…$`, загрузить `.txt` (`pickFile`), drag-and-drop.
  Показывает ошибки формул (`job.mathErrors`) и отсутствующие глифы (`job.missing`).
  Подвал: символов/строк/листов, примерное время (`estimateJob`).
- **Правая** (`TextRight`): `Section`/`Num`/`Sel`/`Check`/`Seg`/`Slider`.
  Шрифт → `Sel` по `allFonts(userFonts)`, превью через `Thumb(textPaths('Съешь…'))`.
  «Живой почерк»: `accuracy` (1..10 → `humanizeFromAccuracy`), `slopeDeg`, `seed` (кнопка «Другой вариант»).
  Формат листа: `Sel` по `SHEETS` + custom W/H, поля `grid4`, разметка (`ruling`/`rulingStep`), `printRuling`.
  Кнопка «Режим Тетрадь в клетку» — пресет тетради 165×205, клетка 5 мм.

### `FontsPanel` — модуль «Почерки»
- **Правая** (`FontsRight`): карточки `FontCard` (имя, `Thumb`, счётчик символов/вариантов/языков).
  Кнопки: Использовать, Буквы (→ `editingFont`), Экспорт `.kfont` (`downloadText`), Удалить, Переименовать.
  Кнопка «Почерк по фото» → `PhotoFont`, «Создать свой почерк» → `GlyphCreator`.
- **Левая** (`FontsLeft`): сетка символов `HANDWRITING_SET` + пользовательские.
  Зелёная метка = есть варианты. Клик → `editingChar`.
- **Центр** (`GlyphCreator`): поле рисования в единицах шрифта (X: −2…16, Y вверх: −5…14).
  Линии: 10 (заглавные), 7 (строчные), 0 (основная, синяя), −3 (хвосты).
  Pointer-события → штрихи → `chaikin(simplify(…, 0.06), 1)` → «Сохранить вариант и дальше»
  сдвигает advance так, что `minX = 0.3`. Варианты хранятся в `glyphs[ch].variants[]`.
  Тестовая строка под полем — мгновенный превью через `layoutText`.

### `ArtPanel` — модуль «Рисунки»
- **Правая** (`ArtRight`):
  - Нет выбора → карточки генераторов `GenCard` (превью через `itemLocalPaths` + `Thumb`).
  - Есть выбор → `Section` с координатами X/Y/масштаб/поворот/лист/цвет + параметры генератора
    (динамически: `Num`/`Check`/`Sel`/`Txt` по `GenDef.params`).
    Спец. UI: `GraphCheck` (валидация выражений), `FormulaHelp` (сниппеты LaTeX), `QrInfo` (размер/надежность).
    Кнопки: Случайный seed, Копия, Удалить.
  - Импорт SVG → `svgToPaths` (`parseSvg`) → `ArtItem.kind='svg'` с путями.
  - Подпись → `SignaturePad` (модалка, 120×40 мм) → `ArtItem.kind='signature'`.
  - Фото → рисунок → `PhotoArt` (модалка).
- **Центр**: `SheetView` с `boxesFor(items)` + `onMoveItem` — перетаскивание мышью.

### `PrintPanel` — модуль «Печать»
- `PrintRight({ prepared, pageCount })`:
  - Выбор листа (`Sel`: все / конкретный).
  - Ошибка `prepared.badCount > 0` — печать запрещена.
  - Статистика: время, длина письма, холостой путь, подъёмы.
  - `SpeedBox` (если не `LOCKED`).
  - «Писать» → `startWriting(prepared)` (проверяет связь, `badCount`, пустой лист).
  - «Обвести границы» → `traceBounds` (ручка вверхе, медленно).
  - Показать стол GUANGKU (`anim.bed` + `bedX`/`bedY` в см) — фото стола под листом.
  - Отправить чужой G-код (`.nc/.gcode`) → `sendGcodeFile`.
  - Скачать G-код (`downloadText`).
  - Продолжить после обрыва → `canResume()` / `resumeAfterBreak()` (`buildResume`).
  - Анимация: `useAnim` (play/pause, скорость 1..50×, ползунок позиции, `travel`).
  - Оптимизация: чекбоксы `reorder`/`twoOpt`/`merge` + отчёт экономии холостого пути.

### `ControlPanel` — модуль «Пульт»
- `ControlRight`:
  - Статус платы (`STATE_RU`), подключение.
  - `PenHeight` + `StartPoint` (встроены).
  - Джог: `Seg` шага (0.1/1/10/50), кнопки стрелок → `jog(dx,dy,step)` через `$J=G91 G21…`.
  - Координаты WPos, ручка вверх/вниз (`penUp`/`penDown`), «Сделать текущую точку началом» (`G10 L20 P1 X0 Y0`).
  - Разблокировать (`$X`), Домой (`$H`), Сброс (`0x18`).
  - Скорость на ходу (realtime `0x90..0x93`) — скрыто в `LOCKED`.
  - Консоль: журнал `ctl.log` (последние 300), поле ввода с историей (↑/↓), Enter → `sendLines`.
  - Настройки платы (`$$`): таблица с редактированием, кнопка «Прочитать».

### `SettingsPanel` — модуль «Настройки»
- `SettingsRight`:
  - Язык/тема, «Показать подсказки».
  - Профиль машины: выбор, копия, удаление, название, «Мастер настройки», «Настройки GUANGKU» (`guangkuProfile`).
  - Ручка: `Sel` режима (`zinv/z/servo/solenoid/custom`) + поля команд/пауз.
  - Скорость (скрыта в `LOCKED`): `drawSpeed`/`travelSpeed`/`accel`/`streaming`/`useG0ForTravel`.
  - Поле/оси: `workW/H`, `offsetX/Y`, `scaleX/Y`, `safetyMargin`, `origin`, `invertX/Y`, `swapXY`, `restAfterMin`.
  - Данные: резервная копия (`snapshot` → `downloadText`), восстановление (`restoreBackup`), сброс (`resetAll`).

### `Wizard` — мастер настройки
- 4–5 шагов (последний «Скорость» скрыт в `LOCKED`):
  1. Подключение: USB (`connectSerial` с подбором baud) или симулятор.
  2. Прошивка: `$I`, `$$`, проверка GRBL, кнопка «Взять размер поля из платы» (`$130/$131`).
  3. Ручка: 4 пресета (`zinv/z/servo/solenoid`) с кнопками «Вверх/Вниз/Работает так».
  4. Оси: тестовый квадрат 20×20 + стрелка → кнопки разворота X/Y/swapXY → измерение линейкой → «Исправить масштаб».
  5. Скорость (не в LOCKED): тест «Каллиграф 1500/3000/5000» → выбор.

### `SpeedPanel` — виджет скорости
- Пресеты: Аккуратно (6000), Как у друга (8000), Быстро (10000), Максимум (15000) — `drawSpeed` + `penFeed`.
- Ползунки: письмо, ручка вверх/вниз (если ось Z).
- Анализ: доля времени на подъём ручки → предупреждение + кнопка «Ход ручки 2 мм».

### `PhotoFont` — почерк по фото (5 этапов)
1. **Шаблон**: `templateSvg` → печать/скачивание, выбор латиницы (+1 лист), кол-во копий.
2. **Фото**: drag-and-drop/камера → `loadPhoto` (до 3200 px) → `runWorker` (vision.worker.ts).
3. **Занято**: прогресс-бар от Worker.
4. **Углы** (если метки не найдены): `CornerEditor` — 4 ручки на центрах меток.
5. **Проверка**: `CellCard` (красные штрихи на фото клетки), флаги `many/big/small/empty`.
   Выбор клеток → «Добавить N букв» → новый шрифт или дописать в существующий → `editingFont`.

### `PhotoArt` — фото → рисунок
- Загрузка фото → `loadPhoto` → Worker `photoart.worker.ts` (`type: 'load'`).
- Стили `STYLES`: `portrait/contour/hatch/stipple/single` — каждый с набором параметров (`PARAM_UI`).
- Подготовка фото: яркость/контраст/гамма/белый фон/негатив.
- Обрезка/поворот: `CropEditor` (рамка с ручками, сетка третей) + `rot` (×90°).
- Ширина рисунка (мм) → предпросмотр SVG + время письма (`estimateJob` + `optimizePaths`).
- «Добавить на лист» → `ArtItem.kind='svg'` с путями результата.

### `CropEditor` — общая обрезка
- `useRotatedUrl` — поворот dataURL на `rot×90°` для показа.
- SVG с `onPointerDown/Move/Up` → 4 угловые ручки + перетаскивание рамки.
- Минимум 5% от размера. Сетка третей для композиции.

### `PenHeight` + `StartPoint`
- `PenHeight`: джог Z (шаг 0.1/0.5/1/2), текущий Z из `ctl.status.wpos[2]`.
  Кнопки «Здесь пишет»/«Здесь поднята» → сохраняют в профиль `penDown`/`penUp` (G1 Z… F{zf}).
  Тест: опустить → линия 20 мм → поднять → вернуться.
  Предупреждение, если зазор < 1.5 мм.
- `StartPoint`: `offsetX/Y` в **сантиметрах** от левого/верхнего края листа.

### `cad/CadView` — холст черчения
- `ResizeObserver` → `fit` → `k = fit * zoom`, `ox/oy` = центр + pan.
- Клавиатура: `Space`=пан, `F3`=привязки, `F8`=орто, `Esc`=отмена/сброс выделения, `Del`=удалить, `Enter`=подтвердить шаг/команду.
- Мышь: ЛКМ — выбор/точка инструмента, ПКМ/Колёсико/Space — панорама, рамка — выбор (crossing влево).
- Привязки: `findSnap` (end/mid/center/quad/int/perp/grid/near) с приоритетом, `ortho` (Shift=инверсия).
- Отрисовка: `entityLines` → `styleLines` (пунктир по ГОСТ) / `annotate` (размеры/штриховка/текст).
  Слои: невидимые скрыты, цвет слоя = цвет ручки.
  Выделение — оранжевый (`#ff8a2a`), толще.
  Призраки инструмента (`preview`), рамка выбора (зелёная/синяя crossing).
  Курсор с крестом при вводе точки, метка привязки (русские названия).
  След симулятора (`simTrace.segs` → `fromMachine`).
  Позиция ручки машины (`wp` → `fromMachine`).
  Командная строка: ввод координат (`parseInput`), алиасы команд, `U`=undo.

### `cad/CadPanels` — панели инструментов и свойств
- **Левая** (`CadLeft`): группы инструментов `TOOLS` из `engine.ts` (рисование/размеры/правка).
  Кнопка инструмента → `startTool(id)`.
  Тип линии (`LINE_TYPES`), высота текста, штриховка (угол/шаг), сетка привязок.
  Слои: радио (текущий), имя, цвет (ручка), видимость, блокировка, удаление пустых.
- **Правая** (`CadRight`):
  - 1 объект → `EntityProps` (поля по типу: точки/радиус/вершины/текст/размер/штриховка).
  - Несколько → слой + тип линии.
  - Импорт DXF (`parseDxf` → масштаб по `SCALES` → `scaleEnt`+`move`).
  - Импорт SVG (`svgToPaths` → полилинии).
  - Экспорт: DXF (`exportDxf`), SVG (группировка по цвету), PNG (canvas 8× ≈ 200 dpi), PDF (print window).
  - Чертёж: масштаб (`SCALES`), `dimText`, `page`, `boldMain`.
  - Очистить чертёж (с подтверждением, отменяемо через Ctrl+Z).

### `cad/engine.ts` — движок инструментов
- `ToolDef`: `id`, `name`, `alias[]`, `group`, `steps[]` (`StepKind`: `point|points|number|pointOrNumber|text|select|pick|picks`),
  `onStep` (после каждого шага), `finish` (в конце), `preview` (призраки), `repeatFrom` (повтор), `hint`.
- 27 инструментов: `line`, `pline`, `rect`, `polygon`, `circle`, `arc` (3 точки), `ellipse`, `spline`, `point`, `text`, `hatch`,
  `dim-linear/aligned/radius/diameter/angular`, `move`, `copy`, `rotate`, `mirror`, `scale`, `offset`, `trim`, `extend`,
  `array`, `array-polar`, `erase`.
- Состояние `CadUi` (Zustand): `tool`, `values[]`, `step`, `sel[]`, `snaps`, `snapOn`, `orthoOn`, `lt`, `textH`, `hatchAngle/Step`, `lastOffset`, `log[]`, `lastTool`, `cursor`, `snap`, `lastPt`, `pxPerMM`.
- `makeCtx()` — доступ к `cad`, `sheetH`, выделенным, `mk/add/replace/msg`.
- `inputPoint` / `pickAt` / `pressEnter` / `submitCommand` — обработка мыши, клавиатуры, командной строки.
- `parseInput` — координаты: `x,y`, `@dx,dy`, `@длина<угол`, слова (`C`=закрыть, `U`=undo).

---

## Сквозные сценарии (user flows)

| Сценарий | Панель/файл | Ключевые шаги |
| --- | --- | --- |
| **Написать текст** | `TextPanel` → `PrintPanel` | Ввод текста → выбор шрифта/размера/полей → модуль «Печать» → «Писать» |
| **Свой почерк по фото** | `FontsPanel` → `PhotoFont` | «Почерк по фото» → распечатать шаблон → написать → сфотографировать → загрузить → (при необходимости) поправить углы → отметить клетки → «Добавить N букв» → открывается `GlyphCreator` для дорисовки |
| **Свой почерк пальцем** | `FontsPanel` → `GlyphCreator` | «Создать свой почерк» → клик по букве → пишем штрихи → «Сохранить вариант и дальше» → тестовая строка внизу |
| **Импорт SVG на лист** | `ArtPanel` | «SVG» → файл → `svgToPaths` → `ArtItem` с путями → настройка X/Y/масштаб/цвет → перетаскивание на листе |
| **Фото → рисунок** | `ArtPanel` → `PhotoArt` | «Фото» → загрузить → выбрать стиль (`portrait`/`contour`/…) → настроить параметры/подготовку/обрезку → «Добавить на лист» |
| **Настроить машину** | `Wizard` | «Мастер настройки» → Подключить USB/симулятор → Прошивка (проверка GRBL) → Ручка (выбрать режим, протестировать) → Оси (нарисовать тест, поправить масштаб/развороты) → Скорость (тест 3 скорости) |
| **Печать / продолжение** | `PrintPanel` | «Печать» → проверка поля → оптимизация → «Писать» → при обрыве: переподключить → баннер «Продолжить с места остановки» → `resumeAfterBreak` |

---

## UI-конвенции (общие для всех панелей)

- **Примитивы** из `../ui/controls.tsx`:
  - `Section` — карточка с заголовком и опциональным `right`.
  - `Num` — `input[type=number]` с валидацией min/max/step, запятая → точка.
  - `Slider` — `input[type=range]` с подписью значения (`fmt`).
  - `Sel<T>` — `select` с опциями `[value, label][]`.
  - `Txt` — `input[type=text]` (mono для G-кода).
  - `Check` — чекбокс с лейблом справа.
  - `Seg<T>` — сегментированные кнопки (radio group), иконки Lucide.
  - `Modal` — модалка с `wide`, `footer`, Escape/клик по фону = закрыть.
  - `downloadText(name, text, type)` — скачивание Blob.
  - `pickFile(accept)` — Promise<File|null>.
  - `safeName(s)` — санитизация имени файла.
- **i18n**: все видимые строки — через `t('Русская фраза')` из `../i18n.ts`.
- **Уведомления**: `notify(text, 'info'|'success'|'error')` из стора (3.5 с / 7 с).
- **Состояния**: `loading` (прогресс-бар/спиннер), `error` (красный бокс), `empty` (подсказка), защита от повторных кликов (`disabled={running/busy}`).
- **Доступность**: `aria-label`, `role="dialog"` у модалок, фокус в полях, клавиатурная навигация.
- **Адаптивность**: панели имеют `max-width`, `grid2`/`grid4` ломаются на узких экранах.

---

## Ссылки

- [../ui/README.md](../ui/README.md) — визуальные примитивы (`SheetView`, `controls`, `photoParts`, `styles.css`)
- [../core/README.md](../core/README.md) — чистый доменный слой (геометрия, шрифты, раскладка, G-код, CAD)
- [./cad/README.md](./cad/README.md) — интерфейс черчения (`CadView`, `CadPanels`, `engine.ts`)
- [../store.ts](../store.ts) — Zustand-хранилище (`Doc`, `UiState`, `SavedState`, профили, `userFonts`)
- [../job.ts](../job.ts) — `buildJob`: текст + рисунки + CAD → листы с путями
- [../printing.ts](../printing.ts) — `preparePrint`: оптимизация, проверка поля, G-код
- [../actions.ts](../actions.ts) — `startWriting`, `togglePause`, `emergencyStop`, `resumeAfterBreak`
- [../machine.ts](../machine.ts) — синглтон `ctl`, `connectSerial`, `connectSimulator`
- [../grbl/README.md](../grbl/README.md) — протокол GRBL, контроллер, транспорты
- [../mobile/README.md](../mobile/README.md) — телефонный интерфейс (писать/пульт, A4/тетрадь, голос, OCR)
- [../fonts/README.md](../fonts/README.md) — сгенерированные почерки (JSON, variants)
- [../tests/README.md](../tests/README.md) — тесты (core, cad, vision, mobile, fonts, locked, math, grbl, qr, photoart, svg, mobile-extras)
- [../assets/README.md](../assets/README.md) — фото стола GUANGKU