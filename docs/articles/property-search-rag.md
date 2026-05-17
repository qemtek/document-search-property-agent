# Building a Property Search Agent with RAG

Property search looks simple from the outside. A buyer chooses a location, a budget, a number of bedrooms, and a few preferences. The website returns matching homes.

In practice, the information is messier than that. A property listing mixes structured data such as price, bedrooms, bathrooms, location, tenure, and status with softer descriptive language: "bright", "low maintenance", "period features", "close to transport", "private terrace", "ideal for families", "scope to improve". Buyers also rarely describe their needs like a database query. They say things like:

> I want a two-bed under £400k but over £200k, ideally somewhere bright and easy to commute from.

Traditional filters are good at some of that. They can handle price, bedrooms, location, and property type. They are much weaker at interpreting the softer parts of the brief, especially when the useful evidence is buried in descriptions, feature lists, agent copy, or eventually images.

This is the kind of problem where retrieval-augmented generation, usually shortened to RAG, starts to become useful.

## Why a Plain Chatbot Is Not Enough

A plain language model should not invent property listings. It should not rely on memory. It should not tell a buyer that a home has a garden unless that claim comes from the listing data.

For this kind of assistant, the model needs access to a known property corpus. It also needs to show its working. If it recommends a home, the user should be able to see the listing evidence behind the recommendation.

That is the core promise of RAG: the model does not answer from memory alone. It first retrieves relevant source material, then writes an answer grounded in that material.

## RAG in Simple Terms

The retrieval step starts by turning every listing into a searchable document. For example, a listing might become:

```txt
2 bed flat for sale
Address: Coach House Court, Loughborough LE11
Location: Loughborough
Price: GBP 147500
Bedrooms: 2
Bathrooms: 1
Property type: flat
Description: Town centre ground floor apartment.
Features: Parking Space No Chain
```

That document is then converted into an embedding: a long list of numbers representing the meaning of the text.

When a buyer asks a question, the question is embedded too. The system compares the question vector against the listing vectors and retrieves the closest matches.

At a high level, the pipeline looks like this:

```txt
Property listings
   ↓
Normalise rows into listing records
   ↓
Build searchable listing documents
   ↓
Generate embeddings
   ↓
Store vectors
   ↓
Buyer question → embedding → similarity search
   ↓
Retrieve matching listings and snippets
   ↓
LLM writes a cited buyer-facing answer
```

The similarity comparison is usually cosine similarity, which is essentially a normalized dot product:

```ts
function cosineSimilarity(a: number[], b: number[]) {
  const dot = a.reduce((sum, value, index) => sum + value * b[index], 0);
  const magA = Math.sqrt(a.reduce((sum, value) => sum + value * value, 0));
  const magB = Math.sqrt(b.reduce((sum, value) => sum + value * value, 0));

  return dot / (magA * magB);
}
```

The important detail is that the listing vectors and the buyer-question vector must be generated with the same embedding model. The answer-writing model can change independently, but the embedding model defines the coordinate system used for search.

## Property Search Needs Hybrid Retrieval

RAG is useful, but it is not a replacement for normal database logic.

If a buyer says:

> two bedrooms, under £400k, greater than £200k

those are hard constraints. They should be handled by structured filtering over fields like `bedrooms` and `price`. A vector search should not be trusted to decide whether £147k is greater than £200k.

Where vector search helps is with fuzzy preferences:

- "bright"
- "low maintenance"
- "good for commuting"
- "period feel"
- "outdoor space"
- "family-friendly"
- "recently renovated"

The strongest architecture is therefore hybrid:

1. Use structured filters for explicit facts: price, bedrooms, bathrooms, status, location, and property type.
2. Use vector search for semantic intent: lifestyle preferences, condition, layout, commute language, and descriptive features.
3. Use the language model after retrieval to explain the shortlist and cite the evidence.

That distinction matters. It keeps the system useful without pretending that embeddings are magic.

## Designing the Demo

We built a standalone prototype property search agent to test this pattern. The first version uses CrawlFeeds-style property listing data and a local dashboard.

The demo has six main parts:

- **Provider adapters** normalise Zoopla- or Trulia-shaped exports into one shared listing model.
- **A document builder** turns each listing into human-readable text for search and citation.
- **An indexer** writes normalised listings and vector records into `data/generated/`.
- **A retriever** combines explicit filters with semantic scoring and labelled relaxed alternatives.
- **An answer agent** writes a buyer-facing response using only retrieved listings and citation snippets.
- **A dashboard** shows the chat, matched homes, evidence snippets, and local lead capture.

The local development dashboard looks like this before a search:

![Property search dashboard before a query](./assets/property-search-rag-dashboard-start.png)

After a buyer brief is submitted, the right-hand panel shows the matched homes and the evidence used by the agent:

![Property search dashboard after a query](./assets/property-search-rag-dashboard-results.png)

The current prototype uses a very small fixture index, so it proves the pipeline rather than the value of the search experience. The real test is indexing a full listing corpus.

## How It Works on a Buyer Brief

Take this query:

> Looking for a 2 bed under £400k but greater than £200k.

The system should split the brief into two kinds of information.

Structured constraints:

```json
{
  "minBedrooms": 2,
  "maxPrice": 400000,
  "minPrice": 200000
}
```

Semantic intent:

```txt
The buyer wants a two-bedroom property within a defined budget band.
If more preferences are included, such as bright, modern, garden, quiet, or near transport,
those become useful semantic signals for ranking.
```

The retriever first applies the hard filters. Then it ranks the surviving listings using semantic similarity and small structured boosts for features that match the buyer's language.

Each returned listing includes citation-ready snippets. The answer agent is then asked to produce a structured response:

- a short buyer-facing summary
- recommended listing IDs
- match reasons
- trade-offs
- citation IDs
- suggested next actions

If a listing is only a partial fit, the system should label it as a relaxed alternative rather than presenting it as an exact match.

## What the Vectors Look Like

The vector index stores one record per searchable listing document. A shortened example looks like this:

```json
{
  "id": "de9d7d51:document",
  "listingId": "de9d7d51",
  "text": "2 bed flat for sale\nLocation: Loughborough\nPrice: GBP 147500...",
  "embedding": [
    0.0124,
    -0.0031,
    0.0448,
    -0.0182,
    0.0067
  ]
}
```

In a real embedding model, the array is much longer. OpenAI's `text-embedding-3-small`, for example, commonly returns 1536 dimensions. The demo can use OpenAI directly or an OpenAI-compatible provider such as OpenRouter, as long as the same embedding model is used for both indexing and query-time retrieval.

## What We Learned

The main lesson is that RAG is useful when it is paired with the right conventional software.

For property search, vectors are good at meaning. They can help connect a buyer's natural language to listing descriptions and features. But hard facts still need hard logic. Price, bedrooms, bathrooms, status, and location should be filtered as structured data.

The second lesson is that citations change the user experience. A buyer should not just see "this home is a good match". They should see the snippet that caused the system to say that.

The third lesson is that small fixture demos are not enough. A two-listing demo is useful for proving the mechanics, but it does not prove whether the system is commercially valuable. For that, the index needs to run over a realistic corpus: hundreds, thousands, or tens of thousands of listings.

## Natural Extensions

The immediate next step is full-corpus indexing. CrawlFeeds-style datasets can include tens of thousands of records, image URLs, descriptions, features, prices, locations, and agent fields. Once indexed, the runtime retriever should query the precomputed vector index directly rather than re-embedding and scanning everything in memory.

For larger client deployments, the local JSON vector store should be replaced by a production vector backend such as Postgres with `pgvector`, Qdrant, LanceDB, Chroma, Pinecone, or Weaviate.

Another natural extension is image understanding. Many property preferences are visual: a bright kitchen, a modern finish, a dated bathroom, a private garden, a cramped room. During indexing, a vision model could analyse the listing images and produce structured observations:

```json
{
  "visibleRooms": ["kitchen", "living room", "garden"],
  "visualFeatures": ["large windows", "modern kitchen", "wood floors"],
  "buyerNotes": ["appears bright", "low-maintenance finish", "outdoor space"]
}
```

Those observations can be added to the listing document before embedding, allowing the buyer to search for things the original listing text may not say explicitly:

> Show me homes with a bright modern kitchen and outdoor space.

That kind of image-derived information should be treated as assistive evidence, not verified fact. It is appropriate for soft buyer preference matching, but not for legal, structural, or compliance-sensitive claims.

Other extensions are straightforward:

- saved buyer profiles
- follow-up questions that refine the search
- CRM integration
- viewing request workflows
- agent-side notes
- "find homes like this image" search
- analytics on missed buyer demand

## Why This Pattern Matters Beyond Property

Property search is a useful example because everyone understands it. But the pattern is broader.

Many businesses have large bodies of semi-structured information: policy documents, contracts, manuals, product catalogues, claims files, support tickets, legal packs, research reports, or internal knowledge bases. Users do not want to browse all of that manually. They want to ask a question and get a grounded answer.

The credible version of that experience is not just "add a chatbot". It is a retrieval system, a source-aware answer layer, and a user interface that makes the evidence visible.

That is where RAG is valuable: not as AI decoration, but as a way to make large document collections usable.
