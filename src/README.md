# src — карта frontend-слоя

Корень десктопной/вебной сборки «Каллиграфа»: точка входа, оболочка приложения, состояние,
сборка задания и подготовка G-кода. Здесь же лежат слои `core`, `features`, `ui`, `grbl`,
`mobile`, `fonts`, `tests` и `assets` — каждый описан своим README.

## Точка входа

`index.html` (в корне репозитория) подключает `/src/main.tsx`. Вторая точка входа —
`mobile/index.html` → `mobile/main.tsx`, она собирается отдельной конфигурацией Vite и
попадает в Android-приложение (см. [../src/mobile/README.md](mobile/README.md)).

## Таблица файлов

| Файл | Роль |
| --- | --- |
| `main.tsx` | Точка входа: React 18 StrictMode, фильтр скорости LOCKED, service worker PWA |
| `App.tsx` | Оболочка: навигация по модулям, TopBar/StatusBar, горячие клавиши, тема, ErrorBoundary, предпросмотр листа, мастер, тур, тосты |
| `store.ts` | Zustand-хранилище: `Doc`, `SavedState`, `UiState`, автосохранение в `localStorage`, undo/redo, профили, `userFonts`, `snapshot`/`restoreBackup`/`resetAll`, `SHEETS`, `findFont` |
| `job.ts` | `buildJob` — текст + рисунки + разметка + CAD → листы с путями; `placeItem`, `groupByColor`, `toSvgD`, `PEN_COLORS`, кэши |
| `printing.ts` | `preparePrint` — оптимизация, проверка поля, разделение на секции по цветам с паузами, G-код и статистика |
| `actions.ts` | Действия над машиной: `startWriting`, `togglePause`, `emergencyStop`, `sendGcodeFile`, `traceBounds`, `canResume`, `resumeAfterBreak`, `useAnim`, `lastJob` |
| `machine.ts` | Связь с машиной: синглтон `ctl`, `useMachine`, `connectSerial` (подбор baud), `connectSimulator`, `simTrace`, `disconnect`, `notifyDone` |
| `i18n.ts` | Переводы ru/ky/en, ключ — русская фраза (`t('Писать')`) |
| `edition.ts` | Публичная редакция: `LOCKED`, `LOCK_F`, `lockProfile` |
| `styles.css` | Стили десктопной оболочки и панелей, переменные темы `data-theme` |
| `photoart.worker.ts` | Web Worker: «фото → рисунок» без блокировки интерфейса |
| `vision.worker.ts` | Web Worker: распознавание почерка по фото шаблона |
| `vite-env.d.ts` | Декларации типов Vite (`/// <reference types="vite/client" />`) |

## Как это работает

### `main.tsx`

1. Если `LOCKED` (публичная редакция), вешает на контроллер фильтр строк:
   `GrblController.lineFilter = (l) => limitLine(l, LOCK_F)` — ни одна команда не уходит
   на машину быстрее `LOCK_F` (2000 мм/мин), и блокирует realtime-байты `0x91` и `0x93`
   (управление подачей).
2. Рендерит `<App />` в `StrictMode`.
3. После первой загрузки регистрирует service worker `./sw.js` (PWA, офлайн-режим);
   в dev и при протоколе `file:` — не регистрирует.

### `App.tsx`

`App` — это `<ErrorBoundary><Shell /></ErrorBoundary>`. `Shell` собирает оболочку:

- **Навигация** — массив `NAV` с семью модулями (`text`, `fonts`, `art`, `cad`, `print`,
  `control`, `settings`); активный модуль хранится в сторе (`s.module`).
- **Левая панель** (`left`), **центр** (предпросмотр листа `SheetView` или `CadView`),
  **правая панель** (`right`) — выбираются по модулю.
- **Тема**: `s.theme` → `document.documentElement.dataset.theme = 'light' | 'dark'`
  (при `system` — через `matchMedia('(prefers-color-scheme: dark)')`); язык → `documentElement.lang`.
- **Предпросмотр**: `buildJob(doc, font)` пересчитывается через `useDeferredValue`,
  чтобы ввод текста не тормозил рисование; в модуле «Печать» дополнительно считается
  `preparePrint` (только для открытого модуля).
- **Горячие клавиши**: `Esc` — аварийная остановка во время письма, `Ctrl+Z`/`Ctrl+Y` —
  отмена/повтор, `Ctrl+S`/`Ctrl+O` — сохранить/открыть проект (`.kproj`),
  `Ctrl+P` — писать, `Пробел` — пауза, `?` — список клавиш, `+`/`−` — зум
  (событие `kg-zoom`), стрелки — джог на «Пульте» или сдвиг рисунка в «Рисунках»,
  `Delete` — удалить выбранный рисунок. В полях ввода действия не срабатывают.
- **Статусная строка**: координаты X/Y, состояние ручки, прошедшее время и остаток,
  кнопки «Писать / Пауза / СТОП», прогресс-бар.
- **Тосты** (`s.toast`), **мастер настройки** (`Wizard`), **список горячих клавиш**,
  **тур для новичка** (первый запуск), **баннер паузы** и **предупреждение об отдыхе моторов**.
- **Кнопка «Подключить машину»**: USB (`connectSerial`) с сохранением скорости порта в профиль
  или симулятор (`connectSimulator`).

### `store.ts`

Источник истины на весь интерфейс (`useApp`). Ключевые типы:

- `Doc` — документ: `name`, `text`, `fontId`, `textOpts`, `sheet`, `ruling`/`rulingStep`,
  `printRuling`, `items` (рисунки `ArtItem`), `cad`.
- `SavedState` — то, что пишется в `localStorage` под ключом **`kalligraf:v1`**:
  `lang`, `theme`, `profiles`, `activeProfileId`, `userFonts`, `doc`, `optimize`,
  `tourDone`, `wizardDone`.
- `UiState` — то, что не сохраняется: `module`, `selectedItem`, `past`/`future` (undo/redo,
  до 100 снимков), `toast`, `wizardOpen`, `shortcutsOpen`, `printPage`, `editingFont`, `editingChar`.

Правила:

- `setDoc(fn, { merge: true })` — «мягкие» изменения (ввод текста) не плодят точки отмены,
  если прошло меньше 800 мс с прошлого.
- Автосохранение — подписка на стор с задержкой 600 мс, снимок собирает `snapshot()`.
- `load()` при загрузке мигрирует старые профили и документ (значения по умолчанию,
  старые настройки GUANGKU).
- `restoreBackup(data)` — импорт резервной копии (с проверкой, что это копия Каллиграфа),
  `resetAll()` — сброс к заводским значениям с удалением ключа.
- Селекторы: `useProfile()` (активный профиль машины), `allFonts(userFonts)`,
  `findFont(id, userFonts)` (встроенные + свои), `uid()`.
- `SHEETS` — форматы листа: A4, A5, «Тетрадь 165×205», «Открытка 148×105».
- `notify(text, kind)` — тост: 3,5 с для info/success, 7 с для ошибки.
- Все профили при чтении и записи пропускаются через `lockProfile()` из `edition.ts`.

### `job.ts`

`buildJob(doc, font)` → `BuiltJob`: массив листов `{ paths, groups, ruling }` плюс
`missing` (символы, которых нет в шрифте), `lines`, `chars`, `mathErrors`.

- Текст раскладывается `layoutText()` (слова помечены группами, чтобы оптимизатор их не путал).
- Рисунки `ArtItem` превращаются в пути через `runGenerator` и размещаются `placeItem`
  (поворот вокруг центра, масштаб, перенос в `x`/`y`); `gost` размещается без сдвига.
- CAD-лист превращается `cadToPaths`, цвет берётся из слоя.
- Разметка (`doc.ruling`) добавляется отдельно; при `printRuling` копируется в начало каждого листа.
- Нумерация групп: `< 0` — разметка, `0…1e6` — слова текста, `≥ 1e6` — рисунки,
  `2e6` — CAD. Это же разделение использует `printing.ts` при оптимизации.
- Кэши: `genCache` (Map до 60 записей) и `placedCache` (WeakMap по неизменяемому `ArtItem`).
- `toSvgD(paths)` — быстрый SVG-путь `M…L…`; `groupByColor` — секции по цвету ручки;
  `PEN_COLORS` и `COLOR_NAMES` — палитра и подписи ручек.

### `printing.ts`

`preparePrint(doc, font, prof, opt, pageIndex)` → `Prepared`:

1. `buildJob` → выбор листов (`pageIndex < 0` — все).
2. `optimizePaths` с группами: текст оптимизируется только внутри слова, рисунки и
   разметка — свободно (`undefinedIfArt`).
3. `outOfBounds` — линии вне рабочего поля (индексы `bad`, `badCount`).
4. Разбиение на секции по цвету ручки; в `pauseMessage` попадают «Положите новый лист»
   и «Вставьте … ручку».
5. `generateGcode(sections, prof)` + `estimateJob` → строки G-кода и статистика
   (время, длина письма, холостой ход, подъёмы ручки). Паузы `M0` в время не входят.

### `actions.ts`

- `useAnim` — независимый стор для анимации предпросмотра (`t`, `speed`, `on`, `travel`)
  и фото стола (`bed`, `bedX`, `bedY`).
- `lastJob.lines` — последнее отправленное задание, нужное для «Продолжить с места остановки».
- `startWriting(prepared?)` — проверяет подключение, состояние `Alarm`, уже идущее задание,
  `badCount` (печать запрещена, если есть линии вне поля) и пустой лист; ставит
  `ctl.mode = профиль.streaming`, сохраняет `lastJob` и вызывает `ctl.stream`.
- `togglePause`, `emergencyStop` (поднимает ручку), `traceBounds` (обводка рамки с поднятой ручкой).
- `sendGcodeFile(file)` — чужой G-код из файла (лимит 30 МБ, комментарии вычищаются).
- `canResume()` / `resumeAfterBreak()` — продолжение после обрыва через
  `buildResume` из `grbl/controller`.

### `machine.ts`

- `ctl` — единственный экземпляр `GrblController` на всё приложение.
- `useMachine()` — `useSyncExternalStore` с троттлингом ~20 обновлений/с.
- `connectSerial(preferred, log)` — Web Serial: запрашивает порт, перебирает скорости
  `[preferred, 115200, 250000, 9600]`, проверяет ответ командой `$I` (таймаут 1,5 с),
  понятные ошибки про занятый порт и драйвер CH340.
- `connectSimulator(speed)` — `SimTransport`, след ручки копится в `simTrace`
  (до 200 000 отрезков), `clearSimTrace()` очищает.
- `disconnect()`, `notifyDone(text)` — звуковой сигнал и системное уведомление «Готово».

### `i18n.ts`

`Lang = 'ru' | 'ky' | 'en'`. Словарь `D` — русская фраза → `[кыргызча, english]`.
`t(ru)` возвращает перевод текущего языка, а если ключа нет — саму русскую фразу,
поэтому добавлять переводы постепенно безопасно. `setLang`/`getLang` меняют язык
(вызывается из `store` через `setState`).

### `edition.ts`

```ts
export const LOCKED = true;
export const LOCK_F = 2000;          // мм/мин
lockProfile(p) → { ...p, drawSpeed: LOCK_F, travelSpeed: LOCK_F, useG0ForTravel: false }
```

`LOCKED=true` включает ограничение скорости в `main.tsx`, скрывает блок скорости в
`SettingsPanel`/`SpeedPanel`/`PrintPanel` и убирает шаг «Скорость» из мастера.

## Схема потока данных

```mermaid
flowchart TD
  U[Пользователь] --> APP[App.tsx: оболочка, навигация]
  APP --> STORE[(store.ts: useApp, localStorage kalligraf:v1)]
  STORE --> DOC[Doc: текст + шрифт + лист + разметка + рисунки + CAD]
  DOC --> JOB["job.ts: buildJob → Path[] по листам"]
  F[src/fonts/*.json + userFonts] --> JOB
  APP --> PREP["printing.ts: preparePrint"]
  JOB --> PREP
  PROF[(профиль машины)] --> PREP
  PREP --> GC[G-code: string[]]
  GC --> ACT[actions.ts: startWriting]
  ACT --> CTL[(machine.ts: ctl = GrblController)]
  CTL -->|Web Serial / симулятор| GRBL[src/grbl: transport + controller]
  GRBL --> M[Машина GRBL / SimTransport]
  M --> ST[status / progress]
  ST --> HOOK[useMachine → App.tsx, панели]
  GRBL --> SIM[simTrace] --> SV[ui/SheetView: след симулятора]
```

## Модуль → панели → назначение

| Модуль (`s.module`) | Левая панель | Центр | Правая панель | Назначение |
| --- | --- | --- | --- | --- |
| `text` | `features/TextPanel.TextLeft` | `SheetView` | `TextPanel.TextRight` | Набрать текст, выбрать шрифт, поля, выравнивание, разметку |
| `fonts` | `FontsPanel.FontsLeft` (сетка букв) или `GlyphCreator` | `GlyphCreator` / `SheetView` | `FontsPanel.FontsRight` | Свои почерки: рисование, импорт `.kfont`/`.ttf`, почерк по фото |
| `art` | — | `SheetView` (выбор и перетаскивание) | `ArtPanel.ArtRight` | Генераторы, импорт SVG, подпись, фото → рисунок |
| `cad` | `features/cad/CadPanels.CadLeft` | `features/cad/CadView` | `CadPanels.CadRight` | Чертёж: инструменты, слои, размеры, DXF/SVG/PNG/PDF |
| `print` | — | `SheetView` | `PrintPanel.PrintRight` | Статистика, проверка поля, «Писать», обвести границы, продолжение |
| `control` | — | `SheetView` | `ControlPanel.ControlRight` | Пульт: джог, высота ручки, начало листа, консоль GRBL |
| `settings` | — | `SheetView` | `SettingsPanel.SettingsRight` | Язык, тема, профиль машины, ручка, поле, резервная копия |

Дополнительно поверх центра рисуются `Wizard` (мастер настройки), список горячих клавиш,
тур и тосты.

## Как добавить новый модуль/панель

1. Добавьте значение в union `Module` в [store.ts](store.ts) (например `'plates'`).
2. Пропишите пункт в массиве `NAV` в [App.tsx](App.tsx) — иконка lucide и русская подпись
   (она же ключ перевода для `i18n.ts`).
3. Добавьте компонент в объект `right` (и при необходимости в `left`) в `Shell` —
   правая панель рендерится как `<aside className="right-pane">`.
4. Состояние модуля держите в `Doc` (если оно входит в проект) или в `UiState`
   (если это режим интерфейса). Изменения документа — только через `setDoc`.
5. Новый экран/панель покройте состояниями `loading` / `error` / `empty`; сетевые и
   файловые операции — с `notify(..., 'error')`.
6. Для панели внутри модуля достаточно нового файла в `features/` и вызова из `right`.

Если нужна новая панель без модуля (диалог), используйте `Modal` из `ui/controls` и флаг в `UiState`.

## Связи

- **Импортирует:** `core/` (геометрия, шрифты, раскладка, G-код, CAD), `features/` (панели),
  `ui/` (`SheetView`, примитивы), `grbl/` (контроллер и транспорты),
  `mobile/limit` (ограничитель скорости для LOCKED), `fonts/*.json`.
- **Импортируют:** `mobile/main.tsx` (только `mobile/MobileApp` и `mobile.css`),
  тесты из `tests/` и скрипты `scripts/`.

Проверка:

```bash
npm ci
npm run build     # tsc -b && vite build
npm test          # vitest run
npm run dev       # http://localhost:5173
```

## Ссылки

- [../README.md](../README.md) — общий обзор проекта, демо и команды
- [core/README.md](core/README.md) — чистый доменный слой
- [core/cad/README.md](core/cad/README.md) — CAD-ядро
- [features/README.md](features/README.md) — панели и сценарии
- [features/cad/README.md](features/cad/README.md) — интерфейс черчения
- [ui/README.md](ui/README.md) — визуальные примитивы
- [mobile/README.md](mobile/README.md) — телефонный интерфейс
- [grbl/README.md](grbl/README.md) — протокол и контроллер GRBL
- [fonts/README.md](fonts/README.md) — сгенерированные шрифты
- [tests/README.md](tests/README.md) — тесты
- [assets/README.md](assets/README.md) — фото стола
