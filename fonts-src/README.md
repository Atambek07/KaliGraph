# Папка `fonts-src/`

Исходные TTF-шрифты под лицензией **SIL Open Font License 1.1 (OFL)**.
Используются скриптом `scripts/build-fonts.ts` для генерации JSON-шрифтов в `src/fonts/`.

---

## Таблица шрифтов (5 шт.)

| # | Папка | TTF-файл | Название в приложении | Автор | OFL.txt |
|---|-------|----------|----------------------|-------|---------|
| 1 | `badscript/` | `BadScript-Regular.ttf` | Рукописный «Школьный» | Gaslight | ✅ |
| 2 | `marckscript/` | `MarckScript-Regular.ttf` | Рукописный «Каллиграфия» | Denis Masharov | ✅ |
| 3 | `caveat/` | `Caveat[wght].ttf` | Рукописный «Быстрый» | Impallari Type | ✅ |
| 4 | `neucha/` | `Neucha.ttf` | Рукописный «Печатный» | Jovanny Lemonad | ✅ |
| 5 | `pangolin/` | `Pangolin-Regular.ttf` | Рукописный «Аккуратный» | Kevin Burke | ✅ |

---

## Как собираются JSON-шрифты

1. Запуск: `npm run build-fonts` (или `npx tsx scripts/build-fonts.ts`).
2. Скрипт читает TTF из `fonts-src/<папка>/`.
3. Парсит через `parseTtf()` → конвертирует `convertFont()` в однолинейный формат.
4. Результат: `src/fonts/<id>.json` (где `id` = `hw-badscript`, `hw-marck`, `hw-caveat`, `hw-neucha`, `hw-pangolin`).
5. В JSON записывается метаданные: `id`, `name`, `author`, `license: 'SIL Open Font License 1.1'`.

---

## Как добавить новый шрифт

1. Создайте папку в `fonts-src/<новое-имя>/`.
2. Положите туда:
   - `FontName-Regular.ttf` (или Variable Font `.ttf`)
   - `OFL.txt` — **обязательно**, оригинальный текст лицензии от автора.
3. Добавьте запись в массив `FONTS` в `scripts/build-fonts.ts`:
   ```ts
   { id: 'hw-newfont', file: 'newfont/FontName-Regular.ttf', name: 'Рукописный «Название»', author: 'Автор (OFL)', tight: 0.5 }
   ```
   - `tight` — коэффициент сжатия контуров (0.3–0.7), подбирайте визуально.
4. Запустите `npm run build-fonts`.
5. Проверьте `src/fonts/hw-newfont.json` и визуально в приложении.

---

## OFL — важные моменты

✅ **Можно**:
- Использовать шрифты в приложении (веб, мобильное, десктоп).
- Конвертировать в другие форматы (JSON, WOFF2) для внутреннего использования.
- Распространять JSON-шрифты как часть приложения (APK, веб-бандл).
- Изменять контуры (в нашем случае — упрощение до однолинейных).

⚠️ **Условия OFL**:
- **Файл `OFL.txt` должен сопровождать шрифт** в любом дистрибутиве.
- Нельзя продавать шрифт **по отдельности** (только как часть ПО).
- Нельзя использовать **зарезервированные имена шрифтов** (Original Font Name) для модифицированных версий.
  - Наши JSON имеют свои `id` (`hw-*`), имена не конфликтуют с оригиналами.
- Модифицированные версии должны иметь **другое имя** (выполнено: `hw-*`).

📄 **JSON также под OFL**:
- Сгенерированные `src/fonts/*.json` являются **производными работами** от OFL-шрифтов.
- Они наследуют лицензию OFL 1.1.
- При распространении приложения (APK, веб) JSON идут вместе с кодом — это допустимо по OFL.
- Если вы выкладываете JSON отдельно (npm-пакет, CDN) — приложите `OFL.txt` соответствующего шрифта.

---

## Структура папки

```
fonts-src/
├── badscript/
│   ├── BadScript-Regular.ttf
│   └── OFL.txt
├── caveat/
│   ├── Caveat[wght].ttf
│   └── OFL.txt
├── marckscript/
│   ├── MarckScript-Regular.ttf
│   └── OFL.txt
├── neucha/
│   ├── Neucha.ttf
│   └── OFL.txt
└── pangolin/
    ├── Pangolin-Regular.ttf
    └── OFL.txt
```

**Не коммитьте** сгенерированные JSON в `fonts-src/` — они в `src/fonts/` (в `.gitignore` или не игнорятся, но править только через скрипт).