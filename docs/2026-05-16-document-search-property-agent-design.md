# Document Search Property Agent Demo Design

## Purpose

Build a buyer-facing property search assistant demo for Pare Studio. The demo shows how a document-search/RAG system can search a large corpus of messy listing documents, understand a buyer's natural-language brief, produce a grounded shortlist, cite the listing evidence it used, and capture viewing interest.

This is the first feasibility demo for the `document-search` case study. It should feel like something a mid-sized estate agency could put on its website, while staying small enough to build and test locally.

## Goals

- Use CrawlFeeds property listing data as the first real-ish corpus.
- Prefer the CrawlFeeds Zoopla UK dataset for the first version because it matches Pare's likely market and includes listing text, structured attributes, agents, locations, and image URLs.
- Keep the same pipeline compatible with larger CrawlFeeds datasets such as Trulia or Redfin.
- Provide a browser dashboard where a buyer can chat with the agent.
- Return ranked property recommendations with images, price, location, beds, baths, match reasons, and citations.
- Show the exact listing snippets used as evidence.
- Ask at most one useful follow-up question when the buyer brief is too broad.
- Capture buyer interest in a viewing without pretending the system can confirm availability.
- Keep the implementation production-shaped, but demo-light.

## Non-Goals

- Scraping live listing websites.
- Confirming real viewing availability.
- Sending enquiries to a real CRM.
- Mortgage advice, valuation advice, legal advice, or investment advice.
- Full estate-agency back-office workflow.
- User accounts or saved searches.
- Multi-tenant permissions.
- Image understanding in the first version.
- Building a general-purpose real estate portal.

## Natural Extension: Vision-Assisted Indexing

Image understanding is a natural phase-two extension once the full listing corpus is indexed and retrieval is working against real CrawlFeeds data. Many property preferences are visual and may not be present in the listing text: apparent natural light, modern finish, dated interiors, open-plan layout, garden quality, period character, room type, or whether a space feels cramped.

The extension would run during indexing:

1. Select a small number of listing images, for example the hero image plus two to four interior images.
2. Send the image URLs to a vision-capable model.
3. Ask for structured observations: visible rooms, apparent condition, light, outdoor space, decor, architectural style, and buyer-relevant caveats.
4. Store those observations on the listing record.
5. Add a concise "image observations" section to the listing document before embedding.

This keeps the runtime RAG flow unchanged: the buyer brief is still embedded, the retriever still searches listing documents, and the agent still cites evidence. The difference is that each listing document now contains both source text and model-generated visual descriptors.

Example buyer briefs enabled by this extension:

- "Show me homes with a bright modern kitchen and outdoor space."
- "Avoid anything that looks dated or cramped."
- "Find period homes that still look recently renovated."

The system should label these as visual inferences, not verified facts. Vision output is appropriate for soft buyer-preference matching, but hard claims such as price, bedrooms, tenure, availability, building condition, legal status, or compliance should continue to come from structured data or verified listing text.

## Dataset

The first target is CrawlFeeds Zoopla UK:

- `name`
- `url`
- `listing_id`
- `listings_category`
- `listing_status`
- `listing_condition`
- `complete_address`
- `num_baths`
- `num_beds`
- `currency`
- `price`
- `max_price`
- `min_price`
- `size_sq_feet`
- `region_name`
- `property_type`
- `property_highlight`
- `tenure`
- `location`
- `postal_area`
- `agent`
- `description`
- `latitude`
- `longitude`
- `images`
- `complete_description`
- `features`
- `uniq_id`
- `scraped_at`

For the demo, the dataset adapter should tolerate missing fields and malformed rows. It should keep source URLs and listing IDs intact because citations need stable identifiers.

If Zoopla data is unavailable or too small, use CrawlFeeds Trulia as the larger fallback. The adapter boundary should make this a configuration change, not a rewrite.

## Recommended Architecture

### Demo Folder

Create the demo under:

`demos/document-search-property-agent/`

The folder should be independent of the Astro marketing site so it can be run, tested, and shown without changing the Pare website.

### Dataset Adapter

The adapter imports CrawlFeeds data and normalises each row into a `Listing` record. Zoopla v1 is CSV. Trulia and larger CrawlFeeds exports may be JSON, so the importer should separate file loading from provider-specific field mapping.

It should:

- parse prices, bedrooms, bathrooms, and square footage into typed fields
- split comma-separated image URLs
- strip HTML from feature fields where needed
- preserve the original source row for debugging
- mark records as usable or skipped with a reason

### Provider Adapter Contract

Each provider adapter should implement the same contract:

- accepted input formats: CSV, JSON array, or JSONL
- canonical ID selection
- field mapping into the shared `Listing` model
- image parsing into an array of URLs
- location normalisation
- price parsing, including price ranges
- bedroom, bathroom, and area parsing, including units
- skipped-row reason reporting

Zoopla v1 mapping:

- ID precedence: `uniq_id`, then `listing_id`, then a stable hash of `url`
- title: `name`
- source URL: `url`
- address: `complete_address`
- location: `location`
- region: `region_name`
- postal area: `postal_area`
- price: `price`
- price range: `min_price` and `max_price`
- currency: `currency`
- bedrooms: `num_beds`
- bathrooms: `num_baths`
- area: `size_sq_feet`
- images: comma-separated `images`
- prose: `description`, `complete_description`, and HTML-stripped `features`

Trulia fallback mapping:

- ID precedence: `_id`, then a stable hash of `url`
- title: `title`
- source URL: `url`
- address: `street_address`
- location: `city`
- region: `state_code`
- postal area: `zip_code`
- price: `price`
- currency: `currency_code`
- bedrooms: parse numeric value from `bedrooms`
- bathrooms: parse numeric value from `bathrooms`
- area: parse square footage from `floorSpace`
- images: comma-separated string or array from `images`
- prose: `description`, `breadcrumbs`, and `features`

### Listing Document Builder

Each listing becomes a searchable document made from structured fields plus prose.

The document should include:

- title and address
- price, bedrooms, bathrooms, property type, tenure, and region
- description and complete description
- features
- agent name
- listing URL

The document text should be human-readable, because snippets will be shown as evidence in the dashboard.

### Embedding and Index Layer

Use an off-the-shelf embedding model and a local index for the first demo.

Preferred path:

- OpenAI embeddings for v1, because the demo can use one API provider for both retrieval and answer generation
- local SQLite or JSONL-backed vector cache for speed of development
- documented upgrade path to Postgres with `pgvector` for client work

The first implementation should not require a separate vector database service. The point is to prove retrieval and agent behaviour before adding infrastructure.

### Retriever

The retriever should combine hard filters with semantic search.

Hard filters:

- max price
- minimum bedrooms
- minimum bathrooms where explicit
- property type where explicit
- location, region, or postal area where explicit

Semantic search:

- commute preferences
- family suitability
- garden/outdoor space
- low-maintenance condition
- renovation appetite
- period character
- proximity language such as "near station", "walkable", "quiet", or "close to schools"

The retriever returns top candidates with scores, matched filters, and evidence snippets.

Retrieval should use this order:

1. Extract explicit constraints from the buyer brief.
2. Apply mandatory filters for explicit price ceiling, minimum bedrooms, and explicit location or postal area.
3. Rank the filtered set by vector similarity plus small structured boosts for exact property type, outdoor space, parking, tenure, and phrase-level feature matches.
4. If fewer than three listings survive, relax one constraint at a time in this order: property type, location radius/region, bedrooms, then price. Do not relax price by more than 10% without clearly labelling the result as over budget.
5. Return exact matches first, then labelled alternatives with the relaxed constraint named.

The agent response should distinguish "matches your brief" from "closest alternatives" so the dashboard does not present compromised recommendations as exact fits.

### Answer Agent

The answer agent receives:

- the buyer's latest message
- prior chat context
- retrieved listings
- citation-ready snippets

It returns structured JSON for the UI:

- buyer-facing message
- whether it needs a follow-up question
- recommended listing IDs in ranked order
- match reasons per listing
- trade-offs per listing
- cited snippet IDs
- suggested next actions

The agent must stay grounded in retrieved listings. If no listing matches, it should say so and offer the closest alternatives or ask a narrowing question.

Use OpenAI for answer generation in v1. Keep the agent wrapper small enough that Claude can be swapped in later if citation behaviour or tone needs improvement.

### Citation Schema

Every cited recommendation should point to one or more citation objects:

- `snippet_id`
- `listing_id`
- `source_url`
- `source_title`
- `source_field`
- `chunk_type`
- `text`
- `start_offset`
- `end_offset`

The `snippet_id` should be stable for a given listing, field, and text span. `start_offset` and `end_offset` are optional when the source field has been normalised, but the citation must still include the exact evidence text shown in the dashboard.

The answer agent may only cite snippets returned by the retriever. If the model recommends a listing without cited snippets, the API should reject or repair the response before it reaches the UI.

### Dashboard

The output is a local web dashboard.

Primary layout:

- main chat panel for the buyer conversation
- right-hand property shortlist panel
- property cards with image, price, location, beds, baths, property type, and match reason
- evidence drawer showing exact listing snippets used by the agent
- lead capture panel for viewing interest

The visual direction should feel like a refined modern estate-agency search experience, not a generic SaaS admin dashboard. Property images are central, and the text should be concise enough to scan.

Build the dashboard as a standalone Vite app inside the demo folder. It should not be an Astro route because the demo needs its own local API, data files, and eventually a larger dependency set than the marketing site.

Desktop layout should use chat plus a right-hand shortlist. On mobile, the chat remains primary and the shortlist becomes a bottom sheet or stacked results section after each answer. Property cards must keep images, price, location, and primary match reason visible without horizontal scrolling.

### Lead Capture

When a buyer expresses interest, the agent should collect:

- name
- email or phone
- preferred viewing time
- listing IDs of interest
- original buyer brief

For the demo, store leads locally in JSONL or SQLite. Do not send emails, SMS messages, or CRM updates in the first version.

Because the dashboard is buyer-facing, the lead form should clearly label itself as a local demo capture. It should not imply a real viewing request has been sent, and it should avoid production privacy claims until a real deployment has privacy copy, retention rules, and contact routing.

## Data Model

### Listing

- `id`
- `source`
- `source_url`
- `title`
- `address`
- `location`
- `region`
- `postal_area`
- `price`
- `min_price`
- `max_price`
- `currency`
- `bedrooms`
- `bathrooms`
- `size_sq_feet`
- `property_type`
- `tenure`
- `agent`
- `status`
- `condition`
- `description`
- `complete_description`
- `features_text`
- `image_urls`
- `latitude`
- `longitude`
- `scraped_at`
- `search_document`

### Listing Chunk

- `id`
- `listing_id`
- `chunk_type`
- `text`
- `embedding`
- `metadata`
- `source_field`
- `source_url`
- `source_title`
- `start_offset`
- `end_offset`

Chunk types:

- `summary`
- `description`
- `features`
- `location`

For v1, one chunk per listing is acceptable if retrieval quality is good enough. Chunking can become more granular once there is enough data to evaluate.

### Chat Session

- `id`
- `created_at`
- `messages`
- `latest_buyer_brief`
- `retrieved_listing_ids`
- `shortlisted_listing_ids`

### Lead

- `id`
- `created_at`
- `name`
- `email`
- `phone`
- `preferred_viewing_time`
- `listing_ids`
- `buyer_brief`
- `chat_session_id`

## Example Buyer Queries

- "I need a three-bedroom house under 550k with a garden, good for two kids, and not too far from a station."
- "Show me low-maintenance flats for a commuter. Not ground floor, ideally with parking."
- "We're downsizing and want somewhere quiet, two beds, easy access to shops, no big renovation."
- "Find me a character property with outdoor space, but I don't want anything listed or too expensive to run."
- "What would you recommend if I care more about space than commute?"

## Agent Boundaries

The assistant can:

- recommend properties from the indexed listings
- explain why a property fits or does not fit a buyer's brief
- compare trade-offs between retrieved listings
- ask clarifying questions
- capture viewing interest

The assistant must not:

- claim a viewing is booked
- claim availability is current unless present in the listing data
- provide mortgage, tax, legal, valuation, or investment advice
- infer protected characteristics
- invent school ratings, crime data, transport times, or local facts not present in the indexed data
- hide uncertainty when the listing text is weak or missing

## Testing Strategy

### Dataset Tests

- CSV rows with missing price, beds, baths, images, and descriptions are handled predictably.
- JSON rows from a Trulia-style fixture map into the same `Listing` model.
- HTML feature fields are converted to readable text.
- Image URL splitting works for single and multiple images.
- Skipped rows include a reason.
- Provider adapters choose stable IDs using the documented precedence.

### Retrieval Tests

Create a small fixture dataset with known listings and expected matches.

Test cases:

- price and bedroom filters exclude unsuitable listings
- semantic wording finds relevant listings without exact keyword matches
- impossible briefs return no exact match plus closest alternatives
- relaxed alternatives name the constraint that was relaxed
- location constraints are respected when explicit
- image URLs and source URLs survive retrieval

### Agent Tests

- broad query produces one follow-up question
- specific query returns a ranked shortlist
- every recommendation includes citations
- no-citation answers are rejected or repaired
- lead capture flow stores the requested fields
- agent refuses advice outside its boundaries

### Dashboard Tests

- chat message submits and renders a response
- property shortlist updates after a response
- evidence drawer opens for a listing
- lead capture can be completed locally
- long listing titles and descriptions do not break the layout

## Implementation Phases

### Phase 1: Retrieval Prototype

- create demo folder
- load a sample CrawlFeeds CSV
- normalise listings
- build searchable text
- embed and cache listing documents
- run local semantic search from test queries

### Phase 2: Agent API

- add chat endpoint
- combine structured filters with semantic retrieval
- generate structured agent responses
- enforce citations and boundaries
- add lead capture storage

### Phase 3: Dashboard

- build browser dashboard
- render chat, shortlist cards, evidence drawer, and lead form
- wire dashboard to local API
- polish responsive layout

### Phase 4: Evaluation Pack

- add fixture listings
- add expected-query tests
- document how to swap Zoopla for Trulia or another CrawlFeeds dataset
- document production upgrade path to Postgres/pgvector

## Implementation Defaults

- Start with CrawlFeeds Zoopla UK. Use the free/sample export first if that is the only available file, but keep the importer ready for the full CSV.
- Use CrawlFeeds Trulia only if we want a much larger US corpus or if the Zoopla file is unavailable.
- Use OpenAI embeddings and OpenAI answer generation for v1 to reduce integration surface.
- Build a standalone Vite dashboard inside `demos/document-search-property-agent/`.
- Store vectors and leads locally in demo-owned files or SQLite. Do not add a hosted database until the retrieval behaviour is proven.

## References

- CrawlFeeds Zoopla UK dataset: https://crawlfeeds.com/datasets/zoopla-uk-real-estate-dataset-in-csv-format
- CrawlFeeds Trulia dataset: https://crawlfeeds.com/datasets/trulia-real-estate-property-listings-dataset
- Pare document-search case study: `src/pages/case-studies/document-search.astro`
