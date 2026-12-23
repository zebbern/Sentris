# Domain Docs

How the engineering skills should consume this repo's domain documentation when exploring the codebase.

This is a **single-context** repo: one vocabulary shared by `frontend/`, `backend/`, `worker/` and `packages/`.

## Before exploring, read these

- **`GLOSSARY.md`** at the repo root.
- **`docs/architecture/adr-*.md`**: read ADRs that touch the area you're about to work in.

If `GLOSSARY.md` doesn't exist, **proceed silently**. Don't flag its absence; don't suggest creating it upfront. The `/domain-modeling` skill (reached via `/grill-with-docs` and `/improve-codebase-architecture`) creates it lazily when terms actually get resolved.

## Where ADRs live

Wherever a skill says `docs/adr/`, use `docs/architecture/` instead. Name new ADRs `adr-<slug>.md`, without a sequence number, and don't create a `docs/adr/` directory.

```
/
├── GLOSSARY.md
└── docs/architecture/
    ├── adr-findings-ownership-and-projection.md
    └── adr-self-hosted-trust-profiles.md
```

## Use the glossary's vocabulary

When your output names a domain concept (in an issue title, a refactor proposal, a hypothesis, a test name), use the term as defined in `GLOSSARY.md`. Don't drift to synonyms the glossary explicitly avoids.

If the concept you need isn't in the glossary yet, that's a signal: either you're inventing language the project doesn't use (reconsider) or there's a real gap (note it for `/domain-modeling`).

## Flag ADR conflicts

If your output contradicts an existing ADR, surface it explicitly rather than silently overriding:

> _Contradicts `adr-findings-ownership-and-projection.md`, but worth reopening because…_
