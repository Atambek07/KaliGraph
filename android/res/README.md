# Ресурсы Android (`android/res`)

Папка с ресурсами, которую `aapt2 compile` собирает в `res.zip`, а `aapt2 link`
вкладывает в APK. Сейчас здесь ровно два файла — они подключаются из [`AndroidManifest.xml`](../AndroidManifest.xml).

| Файл | Что это | На что смотрит манифест |
| --- | --- | --- |
| [`xml/device_filter.xml`](xml/device_filter.xml) | Фильтр USB: какие платы считать машиной | `<meta-data … android:resource="@xml/device_filter" />` |
| [`drawable/ic_launcher.xml`](drawable/ic_launcher.xml) | Векторная иконка приложения | `android:icon="@drawable/ic_launcher"` |

## `xml/device_filter.xml`

```xml
<usb-device vendor-id="6790" />   <!-- CH340 / CH341 (GUANGKU), VID 0x1A86 -->
<usb-device vendor-id="9025" />   <!-- Arduino, VID 0x2341 -->
<usb-device vendor-id="10755" />  <!-- Arduino, VID 0x2A03 -->
```

Зачем нужен: когда к телефону подключается устройство из этого списка, Android предложит
открыть «Каллиграф» (intent-filter `android.hardware.usb.action.USB_DEVICE_ATTACHED`).
Без фильтра пришлось бы запускать приложение вручную.

Фильтр задаётся **только по VID (десятичному)** — `product-id` не указан, поэтому срабатывают
все платы этого производителя. Это то же самое, что `UsbSerial.supported()` в Java-слое:
CH340/CH341 распознаются по VID `0x1A86`, CDC-ACM — по классу интерфейса.

### Как добавить плату

1. Узнайте VID её адаптера в десятичном виде (hex → decimal: `0x2341` → `9025`).
2. Добавьте строку `<usb-device vendor-id="…"/>` в `device_filter.xml`.
3. Обязательно проверьте, что плата проходит `UsbSerial.supported()` в
   [`../src/README.md`](../src/README.md) — иначе телефон предложит открыть приложение,
   но подключиться не получится.
4. Ничего больше менять не нужно: путь и имя файла (`res/xml/device_filter.xml`) закреплены
   ссылкой `@xml/device_filter` в манифесте.

Не добавляйте VID плат, которые не проходят `supported()`, — это создаёт ложные предложения
открыть приложение.

## `drawable/ic_launcher.xml`

Векторная иконка Android (`<vector>`, размер **108dp**, viewport 108×108):

| Элемент | Цвет | Что изображает |
| --- | --- | --- |
| Скруглённый квадрат | `#2B2D6E` | тёмно-синий фон |
| Путь `strokeWidth="6"`, `strokeLineCap="round"` | `#FFFFFF` | белая волнистая линия — след ручки |
| Короткий штрих `M74,84h12` | `#FF8A2A` | оранжевое подчёркивание |

### Как поменять иконку, не сломав сборку

- Имя файла и путь **зафиксированы** манифестом: `res/drawable/ic_launcher.xml`
  и `@drawable/ic_launcher`. Переименовываете — переименуйте и ссылку в `AndroidManifest.xml`.
- Для вектора обязательны: корневой тег `<vector>` с `width`/`height`/`viewportWidth`/`viewportHeight`,
  у каждого `<path>` задан `pathData`, а цвет — либо `android:fillColor`, либо `android:strokeColor`
  (иначе путь невидим). Цвета пишутся как `#RRGGBB`.
- XML должен быть валидным UTF-8: `aapt2 compile` падает на первой синтаксической ошибке,
  а `aapt2 link` — на несуществующем ресурсе `@drawable/…` или `@xml/…`.
- Растровую иконку положите как `res/drawable-*/ic_launcher.png` (переопределение по density),
  имя оставьте тем же — так манифест менять не придётся.
- После правки проверьте обычной сборкой:

```powershell
powershell -ExecutionPolicy Bypass -File build.ps1
```

Если ресурсы собрались, но APK не ставится — смотрите `aapt2 compile`/`aapt2 link` в выводе
скрипта: они первыми сообщат об ошибке в `res/`.

## Связи

- Общий обзор Android-приложения: [`../README.md`](../README.md)
- Java-слой и фильтрация устройств: [`../src/README.md`](../src/README.md)
- Сборка и версии: [`../build.ps1`](../build.ps1), [`../README.md`](../README.md)
