## Что изменено

Кратко опишите суть изменений: какие файлы, какие модули, зачем.

---

## Как тестировалось

Опишите шаги проверки:
- [ ] Unit-тесты (`npm test`)
- [ ] Сборка веба (`npm run build`)
- [ ] Сборка мобильной (`npm run build:mobile`)
- [ ] Ручная проверка в браузере
- [ ] Проверка на устройстве / эмуляторе

---

## Затронутые слои

Отметьте все, что касается изменений:

- [ ] **UI / Components** (src/components, src/pages)
- [ ] **State / Store** (src/store, context)
- [ ] **Canvas / Rendering** (src/canvas, hooks/useCanvas)
- [ ] **Tools / Instruments** (src/tools, кисти, фигуры)
- [ ] **Export / Import** (SVG, PNG, JSON, проектные файлы)
- [ ] **PWA / Service Worker** (public/sw.js, manifest)
- [ ] **Mobile / Capacitor** (android/, mobile/, capacitor.config)
- [ ] **Fonts / OCR** (fonts-src/, scripts/build-fonts.ts, scripts/copy-ocr.mjs)
- [ ] **Build / CI** (vite.config, .github/workflows, package.json)
- [ ] **Docs / README** (README.md, public/README.md, scripts/README.md, fonts-src/README.md)

---

## Чек-лист перед мержем

- [ ] **Тесты проходят** — `npm test` без ошибок
- [ ] **Документация обновлена** — README / комментарии / CHANGELOG при необходимости
- [ ] **Нет секретов** — проверены .env, ключи, токены (не коммитятся)
- [ ] **Сборка успешна** — `npm run build` и `npm run build:mobile` без ошибок
- [ ] **Линт чист** — `npm run lint` (если настроен)
- [ ] **Типы валидны** — `npx tsc --noEmit` без ошибок