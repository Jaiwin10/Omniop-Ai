-- Extensions required by Omniop. pgvector powers semantic retrieval where it measurably helps
-- (full-text search remains the first choice). IF NOT EXISTS keeps this idempotent.
CREATE EXTENSION IF NOT EXISTS vector;
