**English** | [Українська](README.uk.md) | [Русский](README.ru.md)

# AIAssistantAPI

Backend service for a real-estate platform combining two pipelines in a single TypeScript / Express application:

1. **Voice-to-structured-listing AI pipeline:** accepts uploaded voice recordings from realtors, converts audio with `ffmpeg`, transcribes speech via OpenAI Whisper (`whisper-1`), extracts structured listing fields via OpenAI Assistants API v2 / `gpt-4o-mini`, normalizes the JSON output, and maps locations against Kyiv district polygons and Google Sheets landmarks.
2. **Scheduled listings aggregator (OLX & DOM.RIA):** polls partner listing APIs on a `node-schedule` interval with Redis-persisted pagination offsets (`olx_offset`, `dom_offset`), classifies owner vs. realtor listings, enriches geo-coordinates via `@turf/turf` + `src/polygons/kiev.geojson`, and writes records to MySQL.

## Stack

- **Runtime & HTTP:** Node.js, TypeScript, Express 4, Multer
- **AI & Audio:** OpenAI API (`whisper-1`, Assistants API v2, `gpt-4o-mini`), `fluent-ffmpeg` + `ffmpeg-static`
- **Data & Geo:** MySQL (`mysql2`), Redis 4, `@turf/turf`, GeoJSON (`src/polygons/kiev.geojson`), Google Sheets API (`googleapis`), `fast-csv`, `xlsx`
- **Scheduling:** `node-schedule`

## HTTP Endpoints (`src/base/requests.ts`)

| Method | Endpoint | Description |
|---|---|---|
| `POST` | `/send_voice` | Multipart audio upload (`audio` field) → Whisper transcription → Assistant JSON extraction & normalization |
| `POST` | `/get_streets` | Landmark / street lookup synced with Google Sheets |
| `POST` | `/set_values` | Update landmark / configuration sheet values |
| `GET` | `/get_logs` | Read recent pipeline logs from MySQL |
| `GET` | `/get_offset_parsing` | Inspect current OLX and DOM.RIA Redis pagination offsets |
| `POST` | `/set_offset_parsing_olx` | Manually override `olx_offset` in Redis |
| `POST` | `/set_offset_parsing_dom` | Manually override `dom_offset` in Redis |
| `POST` | `/get_redis_data` | Inspect cached parser state in Redis |
| `POST` | `/clear-all-city-olx` | Reset cached OLX city state |
| `POST` | `/clear-all-city-dom` | Reset cached DOM.RIA city state |

## Project Structure

```text
src/
├── main.ts                        # Entry point & scheduled OLX / DOM.RIA job runner
├── polygons/kiev.geojson          # District boundary polygons for geo-enrichment
└── base/
    ├── init/                      # Express server (port 3000) & MySQL/Redis bootstrap
    ├── gpt.ts                     # Whisper transcription, Chat Completions, Assistants v2
    ├── requests.ts                # REST routes & Multer/FFmpeg audio handling
    ├── transformJSON.ts           # Normalization of LLM listing output
    ├── landmarks.ts               # Street/landmark resolution + Google Sheets sync
    ├── sql.ts                     # MySQL persistence & logging
    └── parsers/
        ├── olx.ts                 # OLX listings & realtor classification
        ├── domria.ts              # DOM.RIA listings & realtor classification
        ├── extractRooms.ts        # Room count extraction heuristics
        ├── titleGenerator.ts      # Normalized listing title builder
        └── writeNeccessaryData.ts # Filtering & DB writer
```

## Local Setup

Requirements: Node.js 18+, MySQL, Redis.

```bash
npm install
cp .env.example .env
```

Fill in `.env` (see `.env.example`):

- `GPT` — OpenAI API key
- `ASSISTANT_ID` — OpenAI Assistants v2 ID
- `OLX_CLIENT_ID`, `OLX_CLIENT_SECRET` — OLX API credentials
- `GOOGLE_SHEET_KEY`, `SPREED_SHEED_ID` — Google Sheets API credentials and spreadsheet ID
- `DB_HOST`, `DB_USER`, `DB_PASSWORD`, `DB_NAME` — MySQL connection
- `TOKEN` — service auth token

Run in development or production:

```bash
npm run dev    # ts-node src/main.ts
npm run build  # compile TypeScript to dist/
npm start      # run compiled dist/main.js
```

## License

[MIT](LICENSE)
