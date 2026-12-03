[English](README.md) | [Українська](README.uk.md) | **Русский**

# AIAssistantAPI

Бэкенд-сервис для платформы недвижимости, объединяющий два пайплайна в одном приложении на TypeScript / Express:

1. **Голосовой AI-пайплайн (голос → структурированная запись объекта):** принимает голосовые сообщения риелторов, конвертирует аудио через `ffmpeg`, распознаёт речь через OpenAI Whisper (`whisper-1`), извлекает структурированные поля через OpenAI Assistants API v2 / `gpt-4o-mini`, нормализует JSON и сопоставляет адреса с полигонами районов Киева и справочником ориентиров в Google Sheets.
2. **Плановый агрегатор объявлений (OLX и DOM.RIA):** опрашивает партнёрские API по расписанию (`node-schedule`) с хранением офсетов пагинации в Redis (`olx_offset`, `dom_offset`), классифицирует объявления (собственник / риелтор), обогащает геоданные через `@turf/turf` + `src/polygons/kiev.geojson` и записывает в MySQL.

## Стек

- **Runtime и HTTP:** Node.js, TypeScript, Express 4, Multer
- **AI и аудио:** OpenAI API (`whisper-1`, Assistants API v2, `gpt-4o-mini`), `fluent-ffmpeg` + `ffmpeg-static`
- **Данные и гео:** MySQL (`mysql2`), Redis 4, `@turf/turf`, GeoJSON (`src/polygons/kiev.geojson`), Google Sheets API (`googleapis`), `fast-csv`, `xlsx`
- **Планировщик:** `node-schedule`

## HTTP-эндпоинты (`src/base/requests.ts`)

| Метод | Эндпоинт | Назначение |
|---|---|---|
| `POST` | `/send_voice` | Загрузка аудио (`audio`) → Whisper → извлечение и нормализация JSON через Assistant |
| `POST` | `/get_streets` | Поиск улиц и ориентиров из Google Sheets |
| `POST` | `/set_values` | Обновление справочных значений в таблице |
| `GET` | `/get_logs` | Чтение последних логов пайплайна из MySQL |
| `GET` | `/get_offset_parsing` | Просмотр текущих офсетов парсинга OLX и DOM.RIA в Redis |
| `POST` | `/set_offset_parsing_olx` | Ручная установка `olx_offset` в Redis |
| `POST` | `/set_offset_parsing_dom` | Ручная установка `dom_offset` в Redis |
| `POST` | `/get_redis_data` | Просмотр кешированного состояния парсера в Redis |
| `POST` | `/clear-all-city-olx` | Сброс кешированного состояния городов OLX |
| `POST` | `/clear-all-city-dom` | Сброс кешированного состояния городов DOM.RIA |

## Локальный запуск

Требования: Node.js 18+, MySQL, Redis.

```bash
npm install
cp .env.example .env
```

Заполните `.env` (шаблон в `.env.example`: `GPT`, `ASSISTANT_ID`, `OLX_CLIENT_ID`, `OLX_CLIENT_SECRET`, `GOOGLE_SHEET_KEY`, `SPREED_SHEED_ID`, `DB_HOST`, `DB_USER`, `DB_PASSWORD`, `DB_NAME`, `TOKEN`) и запустите:

```bash
npm run dev    # ts-node src/main.ts
npm run build  # компиляция TypeScript в dist/
npm start      # запуск dist/main.js
```

## Лицензия

[MIT](LICENSE)
