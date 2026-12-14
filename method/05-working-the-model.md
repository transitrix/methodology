---
title: Transitrix — working the model
status: active
last_reviewed: 2026-08-16
audience: public
license: MIT
tags: [transitrix, methodology, change-lifecycle, validation]
---

# Working the model

> How a change to the model flows from a blank file to a merged, validated fact — and what checks it along the way.

## 1. Change lifecycle

Working with the Transitrix repository is structurally identical to working with a software codebase:

1. **Create.** Copy a template from `.templates/` into the appropriate `canon/elements/` or `canon/relations/` folder.
2. **Describe.** Fill in the YAML — element attributes or relation endpoints. Add metadata (owner, status, dates).
3. **Validate.** Run the linter (`.validators/lint.py`) locally. Fix syntax, integrity, and policy errors.
4. **Review.** Open a pull request. Reviewers see the change as a Git diff — the same review surface as for code.
5. **Publish.** Merge triggers CI: diagrams are regenerated, the architecture portal updates, downstream integrations refresh.

What this means for governance — every change is observable, reviewable, and reversible, and who may change what without a human in the loop — is stated once, as doctrine, in [`08-governance.md`](08-governance.md).

Task procedure for versioning a model-backed document (the recipe, an issued render, the revision table inside the PDF): [`guides/how-a-document-is-versioned.md`](../guides/how-a-document-is-versioned.md).

## 2. Validation matrix

Coverage below is for `tools/lint.py` at
`7ff3de8d2335ebbf1606ac83104220ade453059b`, not every installed validator.

| Category | Check |
| --- | --- |
| **Syntax** | Parses canon element/REL YAML; not a full required-field/schema check. Additive capability/application/view checks have bounded coverage. |
| **Atomicity** | Rejects loaded elements' `relations` sections, not permitted inline references; no general REL extra-field prohibition. |
| **Referential integrity** | Requires string `from` / `to` IDs present in loaded elements; rejects `source` / `target`. Checks selected inline fields: `parent`, `goals`, `delivers_changes`, `predecessors`, `owner_role`. Existence does not establish admission or endpoint TYPE. |
| **Semantics** | No general REL enum, admission, endpoint TYPE, lifecycle-containment or ArchiMate-layer enforcement. Unreleased composition-specific admission, type, window, coverage and cycle checks do not establish coverage for other kinds. |
| **Policy** | Missing `metadata.owner` for Active/Production metadata status is a warning. General `updated_at` and deprecated-successor checks are absent. |

`scripts/check-notations.mjs` checks documentation links, IDs, pins and vocabulary
consistency, not adopter model semantics. Full REL schema and general enforcement
remain gaps/separately scoped follow-ups; the REL contract remains authoritative.
Other validators' unavailable coverage is unverified. No severities change here.
On-save checks, CI merge blocking and publishing integrations require adopter
configuration; the lifecycle above is a workflow recipe, not proof of installation.

---

**Next:** [`06-team-operations.md`](06-team-operations.md) — how a team running Transitrix organises its own decisions and work.

**Last reviewed:** 2026-08-16. Split from the former `01-methodology.md` §7–§8 — see [`method/01-methodology.md`](01-methodology.md) for the redirect.
**Status:** Active.
