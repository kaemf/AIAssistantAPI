[English](README.md) | **Українська** | [Русский](README.ru.md)

# AIAssistantAPI

Бекенд-сервіс платформи нерухомості, що поєднує два пайплайни в одному застосунку на TypeScript / Express:

1. **Голосовий AI-пайплайн (голос → структурований запис об'єкта):** приймає голосові повідомлення рієлторів, конвертує аудіо через `ffmpeg`, розпізнає мовлення через OpenAI Whisper (`whisper-1`), витягує структуровані поля через OpenAI Assistants API v2 / `gpt-4o-mini`, нормалізує JSON і прив'язує адреси до полігонів районів Києва та довідника орієнтирів у Google Sheets.
2. **Плановий агрегатор оголошень (OLX та DOM.RIA):** опитує партнерські API за розкладом (`node-schedule`) зі збереженням офсетів пагінації в Redis (`olx_offset`, `dom_offset`), класифікує оголошення (власник / рієлтор), виконує геозбагачення через `@turf/turf` + `src/polygons/kiev.geojson` і записує дані в MySQL.

## Стек

- **Runtime та HTTP:** Node.js, TypeScript, Express 4, Multer
- **AI та аудіо:** OpenAI API (`whisper-1`, Assistants API v2, `gpt-4o-mini`), `fluent-ffmpeg` + `ffmpeg-static`
- **Дані та гео:** MySQL (`mysql2`), Redis 4, `@turf/turf`, GeoJSON (`src/polygons/kiev.geojson`), Google Sheets API (`googleapis`), `fast-csv`, `xlsx`
- **Планувальник:** `node-schedule`

## HTTP-ендпоінти (`src/base/requests.ts`)

| Метод | Ендпоінт | Призначення |
|---|---|---|
| `POST` | `/send_voice` | Завантаження аудіо (`audio`) → Whisper → витяг і нормалізація JSON через Assistant |
| `POST` | `/get_streets` | Пошук вулиць та орієнтирів із Google Sheets |
| `POST` | `/set_values` | Оновлення довідникових значень у таблиці |
| `GET` | `/get_logs` | Читання останніх логів пайплайна з MySQL |
| `GET` | `/get_offset_parsing` | Перегляд поточних офсетів парсингу OLX і DOM.RIA в Redis |
| `POST` | `/set_offset_parsing_olx` | Ручне встановлення `olx_offset` у Redis |
| `POST` | `/set_offset_parsing_dom` | Ручне встановлення `dom_offset` у Redis |
| `POST` | `/get_redis_data` | Перегляд кешованого стану парсера в Redis |
| `POST` | `/clear-all-city-olx` | Скидання кешованого стану міст OLX |
| `POST` | `/clear-all-city-dom` | Скидання кешованого стану міст DOM.RIA |

## Локальний запуск

Вимоги: Node.js 18+, MySQL, Redis.

```bash
npm install
cp .env.example .env
```

Заповніть `.env` (шаблон у `.env.example`: `GPT`, `ASSISTANT_ID`, `OLX_CLIENT_ID`, `OLX_CLIENT_SECRET`, `GOOGLE_SHEET_KEY`, `SPREED_SHEED_ID`, `DB_HOST`, `DB_USER`, `DB_PASSWORD`, `DB_NAME`, `TOKEN`) та запустіть:

```bash
npm run dev    # ts-node src/main.ts
npm run build  # компіляція TypeScript у dist/
npm start      # запуск dist/main.js
```

## Ліцензія

[MIT](LICENSE)
