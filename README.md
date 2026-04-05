# Bauleads Zuerich

Interne Lead-Dashboard fuer fruehe Bauprojekte im Kanton Zuerich. Die App recherchiert mit OpenAI `responses` + `web_search`, normalisiert die Ergebnisse in SQLite und zeigt projektrelevante Firmen, Personen und besonders Bauleitungsrollen mit Quellen an.

## Stack

- Next.js 16 App Router
- TypeScript
- Tailwind CSS 4
- Prisma + SQLite
- OpenAI Responses API mit `gpt-5.4-mini`
- Vitest + React Testing Library

## Setup

1. Umgebungsvariablen anlegen:

```bash
copy .env.example .env
```

2. Datenbank initialisieren:

```bash
npm run db:push
```

3. Entwicklungsserver starten:

```bash
npm run dev
```

## Wichtige Variablen

- `OPENAI_API_KEY`: erforderlich fuer Webrecherche
- `OPENAI_MODEL`: Standard `gpt-5.4-mini`
- `LEAD_CACHE_TTL_HOURS`: Standard `24`
- `LEAD_LOOKBACK_DAYS`: Standard `180`
- `RESEARCH_MAX_PROJECTS`: Standard `8`

## API

- `GET /api/leads`
- `GET /api/leads/:id`
- `POST /api/research/refresh`

`GET /api/leads` akzeptiert optionale Query-Parameter:

- `municipality`
- `stage`
- `q`
- `constructionManagementKnown=true`
- `recencyDays=30`
- `refreshIfStale=1`

## Tests

```bash
npm run test:run
```
