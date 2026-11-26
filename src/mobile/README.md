# mobile — телефонный интерфейс (Android-приложение)

Отдельная точка входа: `mobile/index.html` → `mobile/main.tsx` → `MobileApp`.
Собирается отдельной конфигурацией Vite (`vite.config.mobile.ts`) в `dist-mobile`,
попадает в Android-приложение как `assets/www` (Capacitor / WebView).

**Назначение**: только «Писать» (A4 / тетрадь) и «Пульт». Нет модулей «Рисунки», «CAD», «Шрифты» (кроме своих почерков),
нет мастеров, нет предпросмотра анимации. Скорость машины **жестко ограничена 2000 мм/мин**.

## Таблица файлов

| Файл | Роль |
| --- | --- |
| `MobileApp.tsx` | Корневой компонент: 3 вкладки (Писать / Почерки / Пульт), машина, настройки, голос, OCR, dry-run, продолжение после обрыва |
| `FontsTab.tsx` | Вкладка «Почерки»: по фото листа, рисование пальцем, импорт `.ttf/.kfont`, сохранение файла, встроенные рукописные |
| `jobs.ts` | `dryRunLines` (проверка без чернил), `resumePlan` (продолжение после обрыва, backoff=20 строк до подъёма ручки) |
| `limit.ts` | `MAX_F=2000`, `limitLine` (F→2000, G0→G1), `mobileProfile` (профиль GUANGKU, все скорости ≤ MAX_F), `limitedTransport` (страховка на порту) |
| `native.ts` | `printHtml` (печать шаблона), `saveText` (сохранение файла), `voice` (голос), `recognizePhoto` (Tesseract.js OCR), `signal` (вибрация+звук), `unlockAudio` |
| `androidTransport.ts` | `AndroidTransport` (Transport через `window.KalligrafUsb`), `androidUsbAvailable()`, события `window.__usb` |
| `mobile.css` | Мобильные стили (расширяет `../styles.css`): крупные тач-таргеты, нижние табы, баннеры, прогресс-бар |
| `localStorage` | Ключи `kalligraf-mobile*`: `kalligraf-mobile` (настройки), `kalligraf-mobile-resume` (снимок для продолжения), `kalligraf-mobile-fonts` (свои почерки) |

---

## Как это работает

### `MobileApp` — основной экран

**Состояние** (`Settings` в `localStorage['kalligraf-mobile']`):
```ts
interface Settings {
  fmt: 'a4' | 'nb';           // формат: A4 210×297 или Тетрадь 165×205
  text: string;                // текст для письма
  fontId: string;              // id шрифта (встроенный hw-* или свой u-*)
  size: 's' | 'm' | 'l';       // размер букв (мм) — зависит от fmt
  speed: number;               // всегда = MAX_F (2000)
  swap: boolean;               // поменять верх/низ (для GUANGKU Z-invert)
  accuracy: number;            // 1..10 (живой почерк)
  startLine: number;           // начать со строки N (1-based)
  saved: { name, text }[];     // заготовки текстов
  recent: string[];            // недавние тексты (до 5)
  theme: 'auto' | 'light' | 'dark';
  big: boolean;                // крупный шрифт интерфейса
  sound: boolean;              // звук/вибрация на паузах и конце
}
```

**Машина** (`ctl` — синглтон `GrblController`):
- Подписка через `useSyncExternalStore` с троттлингом 80 мс.
- Подключение: `AndroidTransport` (если `androidUsbAvailable()`) → `limitedTransport` → `ctl.attach`,
  иначе `SerialTransport` (Web Serial) → `limitedTransport`, иначе `SimTransport` (speed=4).
- Все исходящие строки проходят через `limitLine` (F ≤ 2000, G0 → G1).
- `track` — текущее задание для продолжения после обрыва:
  `{ kind: 'write', snap, headLen, from, total } | { kind: 'test' } | null`.

**Подготовка задания** (`prepare`):
- Шрифты: `builtinFonts()` + `userFonts` (из `localStorage['kalligraf-mobile-fonts']`).
- `layoutText` с `textOptions(fmt, size, accuracy)`:
  - A4: s=[4,7], m=[6,10], l=[8,13] (размер, межстрочный).
  - Тетрадь: s=[3.5,10], m=[4,10], l=[5,10] (строка через клетку 10 мм).
  - Поля тетради: top=10, bottom=5, left=5, right=25, indent=10.
- `startLine` → пропуск `N-1` строк через предваряющие `\n`.
- `optimizePaths` (defaultOptimize) → страницы → секции (пауза «Положите новый лист» между листами).
- `generateGcode` + `limitLine` → строки G-кода.
- `estimateJob` → время, длина, подъёмы.

**Продолжение после обрыва** (`ResumeInfo` в `localStorage['kalligraf-mobile-resume']`):
- `snap` (fmt/text/fontId/size/swap/accuracy/startLine), `acked` (индекс последнего `ok`), `total`.
- Фоновый слушатель `ctl.subscribe`:
  - Во время письма: каждую секунду сохраняет `resume` с `acked = lastAckedIndex - headLen + from`.
  - Завершение без ошибки → `saveResume(null)`.
  - Ошибка/обрыв → сохраняет `resume`, показывает баннер «Продолжить».
- `continueResume` → `resumePlan(fullLines, acked, prof, backoff=20)` → `buildResume` → `startJob`.

**Dry-run** (`dryRunLines`):
- Удаляет строки `penDown` (не в `penUp`), `M0/M1`, `G4`.
- Ручка не опускается — проверка траектории.

**Голос** (`native.ts`):
- `voiceAvailable()` → `window.KalligrafNative?.voice` (Android) или `SpeechRecognition` (Web).
- `listen()` → `appendSpoken` (первая буква заглавная, точка в конце, склейка с пробелом/точкой).

**OCR** (`recognizePhoto`):
- `loadImage` → canvas 2000 px max, grayscale + contrast.
- `tesseract.js` (worker, `rus`, локальные модели `ocr/worker.min.js`, `tesseract-core-lstm.wasm.js`, `langData`).
- `cleanOcr`: склейка переносов-дефисов, удаление пустых строк, схлопывание пробелов.

**Сигналы** (`signal`):
- Вибрация: `KalligrafNative.vibrate` или `navigator.vibrate` (паттерн: страница=[300,150,300,150,300], конец=[600]).
- Звук: `AudioContext` (sine), `unlockAudio()` по клику пользователя.
  Страница: 880/660/880 Гц, конец: 660/880/1320 Гц.

**Вкладки** (нижняя навигация):
1. **Писать** (`tab='write'`):
   - Сегмент формата (A4/Тетрадь).
   - `textarea` текста.
   - Инструменты: 🎤 Голос, 📷 Фото (OCR), ☆ Заготовки (сохранённые/недавние), ✕ Очистить.
   - Строка: шрифт (select) + размер (s/m/l сегмент).
   - Отсутствующие глифы → предупреждение.
   - Степпер «Начать со строки» (1..maxLine).
   - Предпросмотр листа: `svg` с `viewBox`, клетка 5 мм (тетрадь), красная линия правого поля.
   - Листы: сегмент переключения страниц.
   - Статистика: листов, время, подъёмов.
   - Кнопки: ⬚ Обвести границы, ◌ Проверка без чернил.
   - Прогресс-бар во время письма.
2. **Почерки** (`tab='fonts'`) → `FontsTab`.
3. **Пульт** (`tab='pult'`) → `Pult`:
   - Позиция ручки (X/Y мм).
   - Шаг джога (1/10/50 мм сегмент).
   - Тач-пэд стрелок (▲/◀/●/▶/▼) → `$J=G91 G21 X… Y… F2000`.
   - Ручка вверх/вниз, «Здесь начало листа» (`G10 L20 P1 X0 Y0`), «В начало» (поднять + G0 X0 Y0).
   - Разблокировать (`$X`), ⇅ Поменять верх/низ (swap penUp/penDown).
   - Тема (auto/light/dark), Крупный шрифт, Звук и вибрация.

**Кнопки действий** (фиксированный футер):
- Не пишет: «✎ Писать» (primary, disabled без связи).
- Пишет (Run): «❚❚ Пауза» → `ctl.pause()`.
- Пауза (Hold): «▶ Продолжить» → `ctl.resume()`.
- Всегда: «■ СТОП» (danger) → `ctl.stop(penUp)`.

**Демо без машины**: кнопка «демо без машины» (если не Android и нет Web Serial) → `SimTransport(speed=4)`.

---

### `FontsTab` — свои почерки на телефоне

**Режимы** (`mode`):
- `null` — список: «Почерк по фото», «Нарисовать пальцем», «Из файла» + карточки своих/встроенных.
- `'photo'` → `PhotoWizard` (5 этапов, как на ПК, но `processSheet` синхронно в основном потоке).
- `{ draw: fontId }` → `DrawEditor` (рисование букв пальцем).

**PhotoWizard** (почерк по фото):
1. Шаблон: `printHtml(templatesHtml(pages, set))` — системная печать Android (можно «Сохранить как PDF»).
   Опция «Добавить английские буквы» (+1 лист).
2. Фото: кнопка «Сфотографировать» → `input type=file capture=environment` → `loadPhoto` → `processSheet`.
3. Занято: прогресс-бар.
4. Углы: `CornerEditor` (если `MarkersNotFound`).
5. Проверка: `CellCard` сетка, флаги, выбор клеток → «Добавить N букв» → новый шрифт или дописать в существующий.

**DrawEditor** (рисование пальцем):
- Поле в единицах шрифта (X: -2..16, Y вверх: -5..14), линии 10/7/0/-3.
- Pointer-события → штрихи → `chaikin(simplify(…, 0.06), 1)`.
- «Сохранить и дальше» → сдвиг `minX=0.3`, `advance = maxX-minX+0.9` → `glyphs[ch].variants.push(v)`.
- Варианты буквы показываются сверху, можно удалить.
- Сетка всех символов (`HANDWRITING_SET` + пользовательские) снизу.

**Импорт файла** (`.ttf/.otf/.kfont/.json`):
- `.ttf/.otf` → `parseTtf` → `convertFont` (однолинейный) → `userFonts`.
- `.kfont/.json` → `importFont` → `userFonts`.
- Уведомление: кол-во символов, есть ли кириллица.

**Сохранение файла** (`.kfont`):
- `saveText(name, 'application/json', JSON.stringify(exportFont(font)))` → Android: Downloads, Web: скачивание.

**Встроенные** (фильтр `!id.startsWith('drafting')`): `hw-badscript`, `hw-marck`, `hw-caveat`, `hw-neucha`, `hw-pangolin`.

---

### `jobs.ts` — утилиты заданий

```ts
// Проверка без чернил: та же программа, но ручка не опускается, нет пауз M0/M1, нет G4
export function dryRunLines(lines: string[], prof: MachineProfile): string[]

// Продолжение после обрыва. lastAcked — индекс последнего 'ok'.
// Отступаем назад на backoff=20 строк до ближайшего penUp — штрих перерисуется целиком.
export function resumePlan(lines: string[], lastAcked: number, prof: MachineProfile, backoff = 20)
  : { lines: string[]; headLen: number; from: number }
```
- `buildResume` из `grbl/controller` собирает: шапка G21/G90, penUp, G0 к точке после `lastAcked`, penDown (если была вниз), хвост задания.
- `headLen` — длина шапки резюма, `from` — индекс в полном задании, с которого продолжаем.

---

### `limit.ts` — жёсткий предел скорости 2000 мм/мин

```ts
export const MAX_F = 2000

// Привести строку к пределу: F > MAX_F → F2000; G0/G00 → G1 (если нет F — добавить F2000); $J без F → добавить F2000
export function limitLine(line: string, max = MAX_F): string

// Профиль для телефона: GUANGKU (Z-invert, workW=210, workH=300), все скорости = MAX_F, useG0ForTravel=false
export function mobileProfile(speed: number, swapPen: boolean): MachineProfile

// Страховка на уровне порта: обёртка Transport, срезает F в write() (замена той же или меньшей длины)
export function limitedTransport(t: Transport, max = MAX_F): Transport
```
- `mobileProfile` используется и в `MobileApp`, и в `androidTransport` (через `limitedTransport`).
- Даже если где-то проскочит `G0` или большой `F`, `limitedTransport` срежет на порту.

---

### `native.ts` — мост к нативному Android

```ts
// Печать HTML (шаблон почерка). В приложении — системная печать (можно «Сохранить как PDF»).
export function printHtml(html: string, name: string)

// Сохранить текстовый файл. В приложении — в «Загрузки».
export function saveText(name: string, mime: string, text: string): Promise<string>

// Распознать речь (русский). В приложении — системный SpeechRecognizer.
export function listen(): Promise<string>

// Склеить продиктованное с текстом: первая буква заглавная, точка в конце.
export function appendSpoken(text: string, spoken: string): string

// Вибрация + звук. unlockAudio() нужно вызвать по клику пользователя.
export function unlockAudio()
export function signal(kind: 'page' | 'done')

// OCR с фото (Tesseract.js, offline). onProgress(0..1) во время распознавания.
export async function recognizePhoto(file: File, onProgress: (p: number) => void): Promise<string>
```
- `window.KalligrafNative` — Java-мост (Capacitor plugin / WebView interface):
  `voice()`, `vibrate(ms)`, `print(html, name)`, `saveFile(name, mime, text)`.
- `window.__native(type, data)` — колбэк из Java: `voice`/`voice-error`, `save`/`save-error`.
- Tesseract.js: модели в `public/ocr/` (копируются при сборке), `cacheMethod: 'none'`.

---

### `androidTransport.ts` — USB-OTG через Java-мост

```ts
interface UsbBridge { open(baud), write(text), close() }
window.KalligrafUsb?: UsbBridge
window.__usb?(type: 'open'|'data'|'error'|'closed', data: string)
```

- `AndroidTransport.open(baud=115200)` → `KalligrafUsb.open` → ждёт `__usb('open')` (таймаут 60 с).
- `__usb('data', chunk)` → накапливает буфер, режет по `\r?\n` → `onLine(line)`.
- `__usb('closed'|'error')` → `onClose(reason)`.
- `write` / `writeByte` → `KalligrafUsb.write`.
- Оборачивается в `limitedTransport` перед `ctl.attach`.

---

### `mobile.css` — мобильные стили

Расширяет `../styles.css`. Ключевые классы:
- `.m-app` — `display: flex`, `flex-direction: column`, `height: 100vh`, `safe-area-inset`.
- `.m-top` — фиксированный хедер: название, индикатор связи (зелёный/жёлтый/красный), состояние, кнопка подключения.
- `.m-banner` — баннеры (пауза смены листа, тревога, продолжение после обрыва, занято).
- `.m-main` — `flex: 1`, `overflow: auto`, `padding: 12px 16px 100px` (место под футер).
- `.m-text` — `textarea` на весь экран, `rows: 5`, `font-size: 1rem` / `1.2rem` (big).
- `.m-tools` / `.m-grid2` / `.m-seg` — тач-кнопки (min-height 44px).
- `.m-sheet-wrap` + `.m-sheet` — SVG предпросмотр с `aspect-ratio`, клетка 5 мм для тетради.
- `.m-progress` — бар прогресса письма (фиксированный внизу main).
- `.m-actions` — `position: fixed`, `bottom: 0`, `left/right: 16px`, `gap: 8px`, кнопки «Писать/Пауза/СТОП» на всю ширину (50/50 или 100).
- `.m-tabs` — `position: fixed`, `bottom: 72px`, 3 таба (Писать/Почерки/Пульт).
- `.m-pult` — пульт: тач-пэд стрелок (grid 3×3), крупные кнопки ручки/начало/разблокировка.
- `.m-font` — карточка почерка: имя, превью SVG, счётчик, кнопки.
- `.m-draw-pad` — поле рисования буквы (aspect-ratio по VB).
- `.m-big-char` — крупная буква (72px) в редакторе.
- `.m-section` / `.m-hint` / `.m-field` / `.m-btn` — аналоги desktop, но крупнее.
- `@media (prefers-color-scheme: dark)` + `[data-theme="dark"]` — тёмная тема.

---

### `localStorage` ключи

| Ключ | Содержимое | Пример |
| --- | --- | --- |
| `kalligraf-mobile` | `Settings` (JSON) | `{ "fmt": "nb", "text": "Привет", "fontId": "hw-caveat", "size": "m", "speed": 2000, "swap": false, "accuracy": 7, "startLine": 1, "saved": [...], "recent": [], "theme": "auto", "big": false, "sound": true }` |
| `kalligraf-mobile-resume` | `ResumeInfo \| null` (JSON) | `{ "snap": {...}, "acked": 1234, "total": 5678 }` |
| `kalligraf-mobile-fonts` | `Font[]` (JSON, только свои `u-*`) | `[{ "id": "u-abc123", "name": "Мой почерк", "glyphs": {...} }]` |

---

## Сборка под Android

1. **Vite конфиг** (`vite.config.mobile.ts`):
   - `root: 'mobile'`, `base: ''` (relative paths для `file://` в WebView).
   - `build.outDir: '../dist-mobile'`, `emptyOutDir: true`.
   - `target: 'es2017'` (Chrome 61 / Android WebView 61+).
   - `rollupOptions.input: 'mobile/index.html'`.
   - `define: { 'process.env.NODE_ENV': '"production"' }`.

2. **Сборка**:
   ```bash
   npm run build:mobile   # → dist-mobile/
   ```
   Результат копируется в Android-проект: `android/app/src/main/assets/www/`.

3. **Capacitor / WebView**:
   - `MainActivity` загружает `file:///android_asset/www/index.html`.
   - Java-мост: `KalligrafNative` (печать, сохранение, голос, вибрация) + `KalligrafUsb` (USB-OTG).
   - Разрешения: `USB_PERMISSION`, `RECORD_AUDIO` (голос), `VIBRATE`, `INTERNET` (не нужно, всё офлайн).

4. **Требования WebView**:
   - Chrome 61+ / Android System WebView 61+ (ES2017: `async/await`, `fetch`, `Promise`, `Map/Set`, `Object.entries`).
   - `WebSettings`: `domStorageEnabled`, `allowFileAccess`, `mediaPlaybackRequiresUserGesture=false` (для звука).

---

## Ссылки

- [../README.md](../README.md) — карта frontend-слоя
- [../features/README.md](../features/README.md) — десктопные панели (общие сценарии: текст, шрифты, рисунки, печать, пульт)
- [../ui/README.md](../ui/README.md) — `SheetView` (используется в мобильном предпросмотре), `controls`, `photoParts`
- [../core/README.md](../core/README.md) — доменный слой (раскладка, шрифты, G-код, оптимизация)
- [../grbl/README.md](../grbl/README.md) — протокол GRBL, `GrblController` (используется в `MobileApp`)
- [../core/gcode.ts](../core/gcode.ts) — `MachineProfile`, `generateGcode`, `estimateJob`, `limitLine`
- [../tests/README.md](../tests/README.md) — `mobile.test.ts`, `mobile-extras.test.ts` (предел скорости, dry-run, resumePlan, limitLine)
- [../../android/README.md](../../android/README.md) — Android-проект (Capacitor, манифест, мосты)