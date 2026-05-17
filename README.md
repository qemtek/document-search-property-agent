# Document Search Property Agent Demo

Buyer-facing property search assistant for the Pare Studio document-search feasibility work. The demo turns local property listing fixtures into searchable documents, retrieves grounded matches from a buyer brief, returns cited recommendations, and renders a local dashboard for chat, property cards, evidence, and lead capture.

## Install

```bash
npm install
```

## Run

Build the local listing index from the bundled Zoopla-style fixture:

```bash
npm run index:listings -- --source zoopla --input data/fixtures/zoopla-sample.csv
```

For a full CrawlFeeds export, point `--input` at the CSV/JSON/JSONL file. Supported sources are `zoopla` and `trulia`. The default embedding mode is deterministic and local; use `--embedding openai` when `OPENAI_API_KEY` is set and you want OpenAI embeddings.

Start the API server:

```bash
npm run server
```

The API runs at `http://127.0.0.1:4174`.

Start the dashboard in another terminal:

```bash
npm run dev
```

Open `http://127.0.0.1:5174`.

## Test and Build

```bash
npm test
npm run build
```

## Data

The first provider target is CrawlFeeds Zoopla UK, with Trulia support included for normalisation coverage. Fixture data lives in `data/fixtures/`. Generated listing indexes and vector caches belong in `data/generated/`. The API loads `data/generated/listings.json` when present and falls back to built-in fixtures when no generated index exists.

Generated leads also live in `data/generated/` and should not contain real personal data.

## Natural Extensions

Vision-assisted indexing is a strong next step after full-dataset RAG is working. CrawlFeeds listing images can be analysed during indexing to produce structured visual observations such as room type, apparent condition, natural light, garden/outdoor space, modern or period features, and decor style. Those observations can then be added to each listing document before embedding, allowing buyer briefs like "bright modern kitchen with outdoor space" to match properties even when the original listing text does not say those words.

This should be treated as assistive evidence, not a source of hard factual claims. Price, beds, tenure, availability, and compliance-sensitive details should still come from structured listing fields or verified source text.

## Demo Boundary

The lead form stores local demo records only. It does not send a viewing request, email an agent, or update a CRM.
