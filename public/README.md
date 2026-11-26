# Папка `public/`

Статические ассеты, которые Vite копирует в `dist/` **без изменений** (без хеширования имён).

## Содержимое

| Файл | Назначение |
|------|------------|
| `favicon.svg` | Иконка приложения (SVG, масштабируемая). |
| `manifest.webmanifest` | Web App Manifest для PWA (имя, иконки, `start_url`, `display: standalone`). |
| `sw.js` | Service Worker — офлайн-кеш, стратегия **Network First** с фолбэком на кеш. |

## Service Worker (`sw.js`)

- **Стратегия**: `network-first` — пытается загрузить с сети, при неудаче отдаёт из кеша.
- **Версия кеша**: константа `CACHE_NAME = 'kalligraf-v1'` (меняйте при каждом релизе для инвалидации).
- **Кешируемые ресурсы**: `index.html`, `manifest.webmanifest`, `favicon.svg`, все JS/CSS из сборки.
- **Офлайн-лимиты**:
  - Максимальный размер кеша: ~50 МБ (браузерный лимит Quota).
  - `opaque` ответы (cross-origin без CORS) не кешируются.
  - Старые версии кеша удаляются при `activate` событии.

## Поток `public/` → `dist/`

```
public/
  favicon.svg          ──► dist/favicon.svg
  manifest.webmanifest ──► dist/manifest.webmanifest
  sw.js                ──► dist/sw.js
```

Vite копирует содержимое `public/` в корень `dist/` при каждой сборке (`npm run build` и `npm run build:mobile`).

## Важно

- **Не кладите сюда** большие бинарники (видео, тяжелые шрифты) — они попадут в продакшн-бандл без оптимизации.
- Шрифты и OCR-воркеры обрабатываются отдельно через `scripts/` и попадают в `src/assets/` или `mobile/public/`.
- Любые изменения в `public/` требуют пересборки для попадания в `dist/`.