# Руководство для контрибьюторов (CONTRIBUTING.md)

Спасибо за интерес к развитию **Kalligraf**! Этот документ описывает процесс разработки, стандарты кода и правила приёма изменений.

---

## 1. Требования к окружению

| Инструмент | Версия | Примечание |
| --- | --- | --- |
| **Node.js** | **20.x или выше** | Рекомендуется LTS (20/22) |
| **npm** | 10+ | Идёт в комплекте с Node |
| **Android SDK** | build-tools + platform `android-34` | Только для сборки APK (Windows) |
| **JDK** | 11+ | Для `javac`, `keytool`, `apksigner` |

> **Важно**: Node < 20 не поддерживается (Vite 5, современный TS, `import.meta` API).

---

## 2. Установка и запуск

```bash
# 1. Клонирование
git clone https://github.com/Atambek07/KaliGraph.git
cd kalligraf

# 2. Зависимости (используйте npm ci для воспроизводимости)
npm ci

# 3. Разработка — веб-версия
npm run dev          # http://localhost:5173

# 4. Разработка — мобильная версия (WebView-подобная)
npm run dev:mobile   # http://localhost:5174

# 5. Сборка продакшн
npm run build        # → dist/ (веб)
npm run build:mobile # → dist-mobile/ (для Android)

# 6. Генерация шрифтов из fonts-src/
npm run build-fonts  # читает TTF, пишет src/fonts/*.json

# 7. Тесты
npm test             # vitest run (все 12 наборов)
```

### Сборка Android APK (только Windows)

```powershell
cd android
powershell -ExecutionPolicy Bypass -File build.ps1
# Результат: android/Kalligraf.apk
```

Предварительные требования см. в [`android/README.md`](android/README.md).

---

## 3. Структура репозитория

```
kalligraf/
├── .github/              # GitHub Actions (CI, релизы)
├── android/              # Нативная оболочка Android (Java, aapt2, d8, apksigner)
│   ├── src/              # MainActivity.java, UsbSerial.java (мост USB ↔ JS)
│   ├── res/              # Ресурсы, device_filter.xml, иконки
│   └── build.ps1         # Сборочный скрипт (без Gradle)
├── fonts-src/            # Исходные TTF (Google Fonts, SIL OFL) + лицензии
├── mobile/               # Точка входа мобильной сборки (index.html, main.tsx)
├── public/               # Статика PWA: manifest, sw.js, favicon
├── scripts/              # Вспомогательные скрипты сборки
│   ├── build-fonts.ts    # TTF → JSON (оптимизированные контуры)
│   └── copy-ocr.mjs      # Копирует wasm/data Tesseract для мобильной сборки
├── src/                  # Основной исходный код (React + TypeScript)
│   ├── assets/           # Изображения (фото стола и т.д.)
│   ├── cad/              # CAD-ядро (примитивы, слои, экспорт DXF/SVG/PDF)
│   ├── core/             # Чистый доменный слой (нет DOM/React)
│   │   ├── cad/          # Геометрическое ядро CAD
│   │   ├── font.ts       # Движок шрифтов (однолинейные, TTF, вариативность)
│   │   ├── geometry.ts   # Векторная математика, оптимизация путей
│   │   ├── generators.ts # Генераторы: текст, формулы, QR, лабиринты, судоку
│   │   ├── svgparse.ts   # Парсинг SVG → пути
│   │   └── template.ts   # Тетрадные листы, рамки ГОСТ
│   ├── features/         # Функциональные модули (панель редактора, почерк, фотоарт, CAD UI)
│   ├── fonts/            # Сгенерированные JSON-шрифты (не править вручную!)
│   ├── grbl/             # Протокол GRBL: transport.ts, controller.ts, codes.ts
│   ├── mobile/           # Мобильные адаптации: androidTransport, native, limit
│   ├── tests/            # 12 файлов тестов (vitest)
│   ├── ui/               # Примитивы UI: SheetView, controls, photoParts
│   ├── App.tsx           # Оболочка: навигация, тема, хоткеи, ErrorBoundary
│   ├── main.tsx          # Точка входа: LOCKED фильтр, PWA SW регистрация
│   ├── store.ts          # Zustand: Doc, UiState, профили, undo/redo, i18n
│   ├── job.ts            # Текст+рисунки+CAD → листы с путями (buildJob)
│   ├── printing.ts       # Оптимизация, проверка поля, G-код, статистика
│   ├── actions.ts        # Действия: startWriting, pause, emergencyStop, resume
│   ├── machine.ts        # Синглтон GrblController, Web Serial / Simulator
│   ├── i18n.ts           # Переводы ru/ky/en (ключ = русская фраза)
│   ├── edition.ts        # Публичная редакция: LOCKED=true, LOCK_F=2000
│   └── styles.css        # Глобальные стили, CSS-переменные темы
├── .editorconfig         # Единые правила отступов/кодировки
├── .gitattributes        # line endings, binary
├── .gitignore
├── CHANGELOG.md          # Keep a Changelog формат
├── LICENSE               # MIT
├── package.json
├── tsconfig.json         # strict, noUnusedLocals, noUnusedParameters
├── vite.config.ts        # Веб-сборка
└── vite.mobile.config.ts # Мобильная сборка (es2017, iife, без dynamic import)
```

### Ключевые папки — что править, а что нет

| Папка | Править? | Правила |
| --- | --- | --- |
| `src/core/` | **Да** | Чистый TS, **нет DOM / React / браузерных API**. Только алгоритмы, геометрия, генерация. |
| `src/fonts/` | **Нет** | Автогенерируется `npm run build-fonts`. Править `fonts-src/` и скрипт генерации. |
| `src/features/` | **Да** | React-компоненты панелей. Следуйте паттернам из `features/` (state через store, i18n через `t()`). |
| `src/ui/` | **Да** | Примитивы переиспользования. Без бизнес-логики. |
| `src/grbl/` | **Да** | Протокол, контроллер, транспорты. Тесты обязательны. |
| `src/mobile/` | **Да** | Адаптации под Android WebView. `limit.ts` — принудительный предел скорости. |
| `android/src/` | **Да** | Java-мост USB. Минимальные изменения, тестируйте на железе. |
| `scripts/` | **Да** | Node-скрипты сборки. ES Modules (`.mjs` / `vite-node`). |
| `tests/` | **Да** | Покрывайте новые кейсы. Запуск: `npm test`. |

---

## 4. Стандарты кода

### TypeScript (tsconfig.json)

```json
{
  "strict": true,
  "noUnusedLocals": true,
  "noUnusedParameters": true,
  "noFallthroughCasesInSwitch": true,
  "isolatedModules": true,
  "moduleResolution": "bundler",
  "target": "ES2022",
  "lib": ["ES2022", "DOM", "DOM.Iterable"]
}
```

- **Строгий режим включён** — никаких `any`, неявных `null`/`undefined`.
- `noUnusedLocals` / `noUnusedParameters` — удаляйте неиспользуемый код или используйте `_` префикс для намеренно неиспользуемых параметров.
- **ES2022 target** — современный JS, никакого транспиляции под старые браузеры (PWA работает в Chrome/Edge/WebView).
- **Модули ESNext** — только `import`/`export`, никаких `require`.

### Стиль кода

| Аспект | Правило |
| --- | --- |
| **Отступы** | 2 пробела (`.editorconfig`) |
| **Кавычки** | Одинарные `'...'` (JS/TS), двойные в JSON |
| **Точки с запятой** | Обязательны |
| **Именование** | `camelCase` переменные/функции, `PascalCase` типы/компоненты, `UPPER_SNAKE` константы |
| **Импорты** | Группируйте: внешние → внутренние (`@/...` или относительные). Пустые строки между группами. |
| **Экспорт** | Предпочитайте `export const/ function` inline, избегайте `export default` (кроме точек входа). |
| **React** | Функциональные компоненты + hooks. `React.FC` не используйте (явные пропсы). |
| **Состояние** | Только через `store.ts` (Zustand). Никаких локальных `useState` для данных, живущих дольше рендера. |
| **Переводы** | **Все пользовательские строки — через `t('Русская фраза')` из `i18n.ts`**. Ключ = русская фраза. Добавления в `i18n.ts` приветствуются. |
| **DOM / browser API в `core/`** | **Запрещено**. `core/` — чистый TS. Если нужно окружение — выносите в `features/`, `grbl/`, `machine.ts`. |
| **Тесты** | Располагайте рядом с кодом в `src/tests/*.test.ts`. Именование: `<module>.test.ts`. |

### ESLint / Prettier

Проект использует **встроенные проверки TypeScript** (`tsc -b`) и **Vitest**. Отдельный ESLint/Prettier не настроен — следуйте `tsconfig.json` и стилю существующего кода.

```bash
# Проверка типов (запускается в CI и при сборке)
npm run build   # включает tsc -b
```

---

## 5. Тестирование

### Запуск

```bash
npm test          # vitest run — все тесты
npm test -- --watch  # watch-режим при разработке
```

### Наборы тестов (12 файлов в `src/tests/`)

| Файл | Охватывает |
| --- | --- |
| `core.test.ts` | Генерация текста, раскладка, шрифты |
| `fonts.test.ts` | Загрузка JSON-шрифтов, метрики, кэш |
| `math.test.ts` | Геометрия, оптимизация путей, bbox |
| `cad.test.ts` | CAD-примитивы, слои, экспорт |
| `grbl.test.ts` | Парсинг ответов GRBL, буфер отправки, статусы |
| `qr.test.ts` | Генерация QR-кодов |
| `svg.test.ts` | Парсинг SVG → пути |
| `vision.test.ts` | OCR (Tesseract), распознавание шаблонов |
| `photoart.test.ts` | Трассировка фото → контуры |
| `locked.test.ts` | Проверка `LOCKED` профиля (2000 мм/мин) |
| `mobile.test.ts` | Мобильные утилиты, лимиты, транспорт |
| `mobile-extras.test.ts` | Дополнительные мобильные кейсы |

### Требования к тестам

- **Новый код = новые тесты**. Покрывайте чистые функции в `core/`, `grbl/`, `mobile/`.
- Тесты должны быть **детерминированными**, без сети, без таймеров (или с `vi.useFakeTimers()`).
- Используйте `describe`/`it` структуру, понятные имена (`it('should clamp feed rate to LOCK_F when LOCKED')`).
- Мокируйте только границы (Web Serial, WebView bridges) — через `vi.fn()` / `vi.mock()`.

---

## 6. Работа с Git: ветки, коммиты, PR

### Стратегия ветвления

| Ветка | Назначение |
| --- | --- |
| `main` | Стабильная, защищённая. Только через PR. Деплой веб-дем происходит отсюда. |
| `develop` | (опционально) Интеграционная ветка для крупных фич. |
| `feature/*` | Новые возможности: `feature/cad-dimensions`, `feature/font-variability`. |
| `fix/*` | Багфиксы: `fix/grbl-buffer-overflow`, `fix/mobile-otg-permission`. |
| `chore/*` | Вспомогательное: `chore/update-deps`, `chore/build-script`. |
| `release/v*` | Подготовка релиза (версия, changelog). Теги создаются из `main`. |

### Конвенция коммитов (Conventional Commits)

```
<type>(<scope>): <краткое описание на русском или английском>

[опционально: подробности, почему сделано, breaking changes]

<footer: refs #issue, BREAKING CHANGE>
```

**Типы**: `feat`, `fix`, `chore`, `refactor`, `docs`, `test`, `perf`, `build`, `ci`, `style`.

**Примеры**:

```
feat(core): добавить генератор геометрических орнаментов
fix(grbl): корректно парсить статус при переполнении буфера
chore(deps): обновить vite до 5.4.11
refactor(mobile): вынести limit.ts в отдельный модуль
docs(readme): обновить инструкцию по калибровке
test(core): покрыть оптимизацию путей кейсами self-intersection
```

### Pull Request — чек-лист перед открытием

- [ ] **Ветка актуальна** — `git fetch origin && git rebase origin/main` (или merge).
- [ ] **Сборка проходит** — `npm ci && npm run build && npm test` без ошибок.
- [ ] **Типы чистые** — `tsc -b` не выдаёт ошибок (`noUnusedLocals` включён).
- [ ] **Тесты зелёные** — все 12 наборов проходят.
- [ ] **Нет секретов** — проверьте `git diff` на наличие ключей, паролей, keystore.
- [ ] **i18n** — все новые пользовательские строки через `t('...')`, добавлены в `src/i18n.ts`.
- [ ] **README обновлены** — если меняли архитектуру, API, CLI-команды или структуру папок, обновите соответствующие `README.md` (корневой, `src/`, `android/`, `mobile/`, `scripts/`, `fonts-src/`, `grbl/`, `core/`, `features/`, `ui/`).
- [ ] **CHANGELOG.md** — добавлена запись в раздел `## [Unreleased]` (Keep a Changelog формат).
- [ ] **Один логический фокус** — PR решает одну задачу. Большие рефакторинги — дробите.
- [ ] **Тестирование на железе** — если изменения затратывают GRBL-протокол, USB-транспорт, мобильную сборку или безопасность (speed limit, emergency stop) — **обязательно протестируйте на реальном плоттере/роботе** и укажите в PR описании: «Протестировано на GUANGKU / CH340 / Android 13».

---

## 7. Тестирование на реальном оборудовании

**Критически важные изменения требуют подтверждения на железе**:

| Область | Что проверять на машине |
| --- | --- |
| `src/grbl/` (transport, controller, codes) | Подключение, отправка G-кода, парсинг статусов, буферизация, realtime-команды (`!`, `~`, `0x85`, `0x91`, `0x93`). |
| `src/machine.ts` | Web Serial connect/disconnect, симулятор, автоподбор baud. |
| `src/mobile/androidTransport.ts` + `android/src/` | USB OTG: CH340/CH341, CDC-ACM. Разрешения, переподключение, скорость 115200. |
| `src/edition.ts` + `src/mobile/limit.ts` | Жёсткий предел 2000 мм/мин, блокировка override, аварийная остановка (`Esc` / кнопка СТОП). |
| `src/actions.ts` | `startWriting`, `emergencyStop`, `traceBounds`, `resumeAfterBreak`, паузы между листами. |
| `android/build.ps1` | Сборка APK, установка, запуск, подключение машины, печать тестового квадрата. |

> **Правило**: В PR описании обязательно укажите: «Протестировано на [модель платы / робот] с [Android версия / браузер] — печать тестового квадрата / текста прошла без ошибок». Без этого PR в зону безопасности не вливается.

---

## 8. Обновление документации (README)

При изменении любого аспекта проекта **обязательно** обновите соответствующие `README.md`:

| Изменили | Обновите |
| --- | --- |
| Архитектуру, команды, стек, структуру | Корневой `README.md` |
| Внутреннюю структуру `src/` | `src/README.md` |
| Android-сборку, Java-мост, USB | `android/README.md` |
| Мобильную точку входа, Vite config | `mobile/README.md` (если есть) или создайте |
| Скрипты генерации шрифтов / OCR | `scripts/README.md` |
| Исходные шрифты, лицензии | `fonts-src/README.md` |
| GRBL-протокол, контроллер | `src/grbl/README.md` |
| Ядро генерации, геометрия | `src/core/README.md` |
| CAD-модуль | `src/core/cad/README.md` |
| Панели фич | `src/features/README.md` |
| UI-примитивы | `src/ui/README.md` |
| Тесты | `src/tests/README.md` (если есть) или создайте |
| Ассеты | `src/assets/README.md` |

Формат: Markdown, таблицы, схемы Mermaid (как в существующих README). Русский язык основной, английский — для международных контрибьюторов.

---

## 9. Безопасность и секреты

### Что НИКОГДА не коммитить

- `*.keystore`, `*.jks`, `*.p12` — ключи подписи Android (уже в `.gitignore`).
- Пароли от keystore, GitHub tokens, API keys.
- Файлы `.env` с реальными секретами (используйте `.env.example` для шаблона).
- Личные данные, сертификаты, приватные SSH-ключи.

### Публикация релизов

- APK в GitHub Releases подписывается **вашим личным keystore**.
- В CI (`.github/workflows/release.yml`) секреты настраиваются в **Settings → Secrets and variables → Actions** (`KEYSTORE_BASE64`, `KEYSTORE_PASSWORD`, `KEY_ALIAS`, `KEY_PASSWORD`).
- **Не публикуйте** keystore в репозитории, не пишите пароли в документации.

---

## 10. Релизный процесс

1. Обновите версию в `package.json` (SemVer: `MAJOR.MINOR.PATCH`).
2. Обновите `CHANGELOG.md` — перенесите записи из `## [Unreleased]` в `## [vX.Y.Z] - YYYY-MM-DD`.
3. В `android/build.ps1` поднимите `--version-code` (обязательно расти) и при необходимости `--version-name`.
4. Создайте тег: `git tag -a vX.Y.Z -m "Release vX.Y.Z"` и `git push origin vX.Y.Z`.
5. GitHub Action соберёт `kalligraf-web.zip` и `Kalligraf.apk`, прикрепит к Release.

---

## 11. Лицензия

Внося изменения, вы соглашаетесь, что ваш код распространяется под **MIT License** (см. `LICENSE`). Шрифты в `fonts-src/` — под **SIL Open Font License 1.1**.

---

## 12. Полезные ссылки

- Основной `README.md` — обзор, демо, быстрый старт
- `src/README.md` — карта frontend-слоя, поток данных, как добавить модуль
- `android/README.md` — полная инструкция по сборке APK
- `src/grbl/README.md` — протокол, контроллер, транспорты
- `src/core/README.md` — чистый доменный слой
- `src/tests/` — примеры тестов
- `.github/workflows/` — CI (lint, typecheck, test, build, release)

---

## 13. Вопросы и помощь

- **Баги / идеи**: [GitHub Issues](https://github.com/Atambek07/KaliGraph/issues)
- **Безопасность**: [Security Advisory](../../security/advisories)
- **Обсуждение архитектуры** — откройте Issue с меткой `discussion` или `rfc`.

---

> **Кратко**: `npm ci → npm run build → npm test → git push → PR → review → test on hardware → merge`. Держим код чистым, типы строгими, строки — в i18n, секреты — вне репо. Удачи!