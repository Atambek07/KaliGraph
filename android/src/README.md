# Java-слой Android-приложения

Нативная часть «Каллиграфа»: два класса в пакете **`kg.kalligraf.mobile`**.

| Файл | Назначение |
| --- | --- |
| [`MainActivity.java`](kg/kalligraf/mobile/MainActivity.java) | Окно приложения: WebView с интерфейсом, мосты JS↔Java, разрешение USB, печать, голос, сохранение файлов, вибрация |
| [`UsbSerial.java`](kg/kalligraf/mobile/UsbSerial.java) | Последовательный порт через USB-OTG **без сторонних библиотек**: CH340/CH341 и CDC-ACM |

Сборка — через [`../build.ps1`](../build.ps1) (без Gradle); сюда же скрипт копирует `res/` и `src/`.

## `MainActivity.java`

### WebView

- `setJavaScriptEnabled(true)`, `setDomStorageEnabled(true)`;
- `setAllowFileAccess(false)` и `setAllowContentAccess(false)` — веб-код не читает файлов устройства;
- интерфейс загружается по адресу `https://app.kalligraf.local/index.html`;
  `shouldInterceptRequest` отдаёт файлы из `assets/www` (папка `dist-mobile` после сборки),
  `shouldOverrideUrlLoading` не даёт уйти на любой другой хост;
- заголовок `Access-Control-Allow-Origin: *` обязателен: без него WebView молча отбрасывает
  модульные скрипты и стили — получается белый экран;
- `WebChromeClient`:
  - `onShowFileChooser` — выбор файла: для `image/*` камера или галерея, иначе любой файл
    (шрифт `.ttf` или почерк `.kfont`);
  - `onConsoleMessage` — ошибки интерфейса пишутся в logcat с меткой `Kalligraf`
    (`adb logcat -s Kalligraf`).

### Мосты в JavaScript

```java
web.addJavascriptInterface(new Bridge(), "KalligrafUsb");       // USB
web.addJavascriptInterface(new NativeBridge(), "KalligrafNative"); // телефон
```

### USB и разрешения

- `UsbManager` получается в `onCreate`.
- `connect(baud)` ищет первое устройство, проходящее `UsbSerial.supported()`:
  - разрешение уже есть → сразу `openPort()`;
  - нет → `usb.requestPermission()` через `PendingIntent` с действием
    `kg.kalligraf.mobile.USB_PERMISSION` (на Android 12+ флаг `FLAG_MUTABLE`);
- ответ приходит в `BroadcastReceiver`: успех → `openPort(device, baud)`, отказ → событие
  `error` «Нет разрешения на USB»;
- тот же receiver ловит `ACTION_USB_DEVICE_DETACHED` и закрывает порт с причиной
  «Кабель машины отключён»;
- на Android 13+ receiver регистрируется с `RECEIVER_NOT_EXPORTED`.

### Прочие возможности телефона

- **Печать** — `printHtml(html, name)`: временный `WebView` рендерит HTML и уходит в
  `PrintManager` (бумага ISO A4, поля «без полей») — работает и обычный принтер, и «Сохранить как PDF».
- **Голос** — `RecognizerIntent.ACTION_RECOGNIZE_SPEECH`, язык `ru-RU`; результат уходит
  событием `voice`, отказ или отсутствие распознавателя — `voice-error`.
- **Сохранение файла** — `saveFile(name, mime, text)`: на Android 10+ через
  `MediaStore.Downloads` (папка «Загрузки»), ниже — в `getExternalFilesDir()`; успех/ошибка
  уходят событиями `save` / `save-error`.
- **Вибрация** — `VibrationEffect.createOneShot`, длительность зажимается в 10…2000 мс.
- **Экран не гаснет** — `FLAG_KEEP_SCREEN_ON` в `onCreate`.

### Lifecycle

| Метод | Что делает |
| --- | --- |
| `onCreate` | WebView, мосты, receiver, первый `loadUrl` (или `restoreState`) |
| `onSaveInstanceState` | `web.saveState()` — вкладка переживает поворот экрана |
| `onDestroy` | закрытие порта, отписка receiver, `web.destroy()` |

## `UsbSerial.java`

Работает напрямую с `UsbManager`/`UsbDeviceConnection`, без Android-библиотек и без
сторонних драйверов.

- `supported(device)` — `true`, если VID равен `0x1A86` (CH340/CH341), либо если у устройства
  есть интерфейс класса CDC-Data (Arduino с родным USB).
- `open(manager, device, baud, listener)`:
  1. `openDevice()`;
  2. по VID выбирается инициализация — `initCh340(baud)` или `initCdc(baud)`;
  3. запускается поток чтения.
- `initCh340` — набор control-запросов чипа WCH: версия, сброс, скорость, 8N1,
  включение DTR/RTS. Скорость считается делителем от 1532620800/baud.
- `initCdc` — находит интерфейсы COMM + CDC-DATA, шлёт `SET_LINE_CODING` (baud, 8N1)
  и `SET_CONTROL_LINE_STATE` (DTR + RTS).
- `claim()` — захват интерфейса; если занят другим приложением, выбрасывается `IOException`
  с сообщением «USB занят другим приложением».
- Поток `usb-read` (daemon) крутится в `while (running)` и читает bulk-канал с таймаутом 200 мс,
  отдавая данные в `Listener.onData(bytes, len)`.
- `write(byte[])` — `synchronized`, пишет до конца частями (таймаут 2000 мс).
- `close()` — останавливает поток (`join(500)`), отпускает все захваченные интерфейсы,
  закрывает соединение.

## Контракты JS ↔ Java

### Из JavaScript в Java: `window.KalligrafUsb`

| Метод | Поведение |
| --- | --- |
| `open(baud: number)` | ищет плату и запрашивает разрешение USB (асинхронно) |
| `write(text: string)` | пишет строку в порт; если порт закрыт — событие `closed` |
| `close()` | закрывает порт |

### Из Java в JavaScript: `window.__usb(type, data)`

| `type` | Значение `data` |
| --- | --- |
| `open` | название USB-устройства — порт готов |
| `data` | кусок входящих байт (строка в `ISO-8859-1`, разбивается на строки уже в TS) |
| `error` | текст ошибки (нет разрешения, плата не найдена, сбой записи) |
| `closed` | причина закрытия («Кабель машины отключён», «Порт закрыт») |

### Из JavaScript в Java: `window.KalligrafNative`

| Метод | Поведение |
| --- | --- |
| `voice()` | открывает системный распознаватель речи (`ru-RU`) |
| `vibrate(ms: number)` | вибрация |
| `print(html, name)` | системная печать HTML |
| `saveFile(name, mime, text)` | сохранение текста (в «Загрузки»), выполняется в отдельном потоке |

### Из Java в JavaScript: `window.__native(type, data)`

| `type` | Значение `data` |
| --- | --- |
| `voice` | распознанный текст |
| `voice-error` | причина («Не расслышал…», «нет распознавания речи») |
| `save` | путь сохранённого файла |
| `save-error` | текст ошибки |

`__native` работает и как «промис»: в `src/mobile/native.ts` на тип вида `voice`/`save`
регистрируется ожидание, а тип с суффиксом `-error` завершает его отказом.

## Потоки и потокобезопасность

- **UI-поток** — всё, что касается WebView: `web.evaluateJavascript`, `loadUrl`, печать,
  выбор файла, голос. Все колбэки из Java сводятся в него через `Handler(Looper.getMainLooper()).post(...)`.
- **Поток `usb-read`** — только чтение bulk-канала; он не трогает WebView, а отдаёт данные
  в лямбду, которая постит событие в UI-поток.
- **Отдельный поток** — `saveFile` (запись в MediaStore), чтобы не блокировать интерфейс.
- `volatile` — поле `port` в `MainActivity` (читается из UI-потока после записи) и `running`
  в `UsbSerial` (флаг остановки читателя).
- `synchronized` — метод `write()` в `UsbSerial`: один вызов из JS не наложится на другой.
- События в WebView всегда уходят через `ui.post(...)`, то есть всегда из UI-потока.

## Как добавить метод моста

1. Внутри `MainActivity` добавьте в `Bridge` (USB) или `NativeBridge` (телефон) метод
   с аннотацией `@JavascriptInterface`.
2. Первым действием — `ui.post(...)`, если метод задевает UI; долгую работу вынесите
   в `new Thread(...)`.
3. Ответ отправляйте событием: `emit(type, data)` для USB или `emitNative(type, data)`
   для телефона. Оба экранируют строку через `JSONObject.quote` — ручная склейка JS запрещена.
4. Опишите тип события в TS: `src/mobile/androidTransport.ts` (`window.__usb`) или
   `src/mobile/native.ts` (`window.__native`).
5. Проверьте сборку `powershell -ExecutionPolicy Bypass -File build.ps1` и посмотрите logcat:
   ошибки консоли WebView идут под меткой `Kalligraf`.

**Что нельзя логировать:** текст задания, продиктованный пользователем текст, содержимое
файлов и результаты распознавания фото. В logcat попадают только события и тексты ошибок —
остальное в журналах не храните.

## Связи

- Общий обзор Android-приложения: [`../README.md`](../README.md)
- JS-сторона USB-моста: [`../../src/mobile/androidTransport.ts`](../../src/mobile/androidTransport.ts)
- JS-сторона телефона (голос, печать, файлы): [`../../src/mobile/native.ts`](../../src/mobile/native.ts)
- Ресурсы и фильтр USB: [`../res/README.md`](../res/README.md)
