---
title: Transitrix — repository structure
status: active
last_reviewed: 2026-08-16
audience: public
license: MIT
tags: [transitrix, methodology, repository, zones]
---

# Repository structure

> How a Transitrix-managed repository is laid out on disk.

## 1. Repository structure

A Transitrix-managed repository organises content per organisation. Multiple organisations can coexist in a single repository (multi-tenant structure). Each organisation's content is split into three parallel **zones** — `canon`, `field`, and `codex` — defined in [`notations/CONTRACT.md`](../notations/CONTRACT.md) §5. The zones are parallel, not stacked: validated truth (`canon`), raw source material (`field`), and externally-given constraints (`codex`) sit side by side.

```
organizations/
├── <org_slug>/
│   ├── README.md                  # Organisation overview
│   ├── GETTING_STARTED.md         # Onboarding for the team
│   ├── CONVENTIONS.md             # Local naming conventions and overrides
│   ├── AGENTS.md                  # Assistant-neutral agent guide
│   ├── transitrix.yaml            # Adopter manifest — pinned methodology version, notations, zones
│   ├── canon/                     # Zone: validated, authoritative model
│   │   ├── elements/              # Atomic elements by ArchiMate layer (1 element = 1 file)
│   │   │   ├── 01_motivation/     # Goals, constraints, requirements, stakeholders
│   │   │   ├── 02_business/       # Roles, actors, processes, products, rules
│   │   │   ├── 03_application/    # Components, services, data objects
│   │   │   ├── 04_technology/     # Nodes, technology services, equipment
│   │   │   └── 05_implementation/ # Activities, changes
│   │   ├── relations/             # First-class, time-aware relations (1 relation = 1 file)
│   │   └── assertions/            # Compliance assertions (REQUIREMENT ↔ subject)
│   ├── views/                     # Derived projections: compositions over elements (sibling of canon/)
│   │   ├── goals/  capabilities/  processmap/  bpmn/  dgca/
│   │   └── blocks/  activities/  products/  applications/  scenarios/  …
│   ├── field/                     # Zone: raw material — interviews, surveys, observations, drafts
│   ├── codex/                     # Zone: external laws / regulations + internal policies / standards
│   │   ├── external/<jurisdiction>/
│   │   └── internal/
│   ├── operations/                # Operational layer (NOT a zone) — team's own ADRs + Work Items (§1.1)
│   │   ├── decisions/             #   ADR-YYYY-MM-DD-<slug>.md (or legacy ADR-NNNN-<slug>.md)
│   │   └── work-items/            #   WI-NNNN-<slug>.md
│   ├── .templates/                # Copy-and-fill templates for elements / relations / views
│   └── .validators/                # Lint and schema scripts
```

Two layers stay separate at the organization root:

- **`canon/`** holds validated, authoritative model state: atomic elements (`canon/elements/`), first-class relations (`canon/relations/`), and compliance assertions (`canon/assertions/`). `canon/` contains **no views**.
- **`views/`** (sibling of `canon/`, not nested inside it) holds derived projections over the canonical elements and relations. A goals tree is a hierarchy referencing many Goal elements. A BPMN diagram is a detailed flow over a single BusinessProcess element. A products list is a filtered view over all elements of type Product. Views aggregate; elements stay atomic.

Every canonical artefact carries an **admission record** and a **primitive lifecycle** (`valid_from` / `valid_to`) — both defined in [`notations/CONTRACT.md`](../notations/CONTRACT.md) §6–7. Attributes that change over time live in `*.history.yaml` sidecars, not inline.

**Dependency:** views depend on elements and relations, never the reverse. Canon wins on conflict — if an element and a view disagree, the element is authoritative and the view is stale. Deleting the entire `views/` folder loses no model knowledge; all projections regenerate from elements + view configuration files (see [`notations/CONTRACT.md`](../notations/CONTRACT.md) §14.1 — the reconstruction invariant).

**Preserving empty zones in Git.** Use a regular, exactly zero-byte `.gitkeep` in each directory that must survive checkout. It is repository metadata, not an admitted artefact. Any content (even a newline) removes that exemption; other hidden files remain subject to zone enumeration. See [CONTRACT §6.5](../notations/CONTRACT.md#65-zone-enumeration--every-file-is-validated-or-reported) and its [conformance examples](../notations/examples/zone-enumeration/README.md).

### 1.1a Legacy layout (`canon/views/` — deprecated)

Repositories created before 2026-08-26 may carry views nested inside `canon/views/`. This layout is **legacy**. The new normative layout places `views/` as a sibling of `canon/` at the organization root, not nested inside `canon/`.

**Transition:** A repository may carry both `canon/views/` and the root-level `views/` during migration. The **diagnostic `MIX-001`** fires when both layouts are present in the same organization, naming the paths and directing migration to the normative layout. A validator using this diagnostic MUST warn that the legacy layout is not canonical state and SHOULD halt admission of new elements into `canon/views/`. See [`notations/CONTRACT.md`](../notations/CONTRACT.md) §14.5 ("Legacy layout coexistence") for the full diagnostic rule.

### 1.1 Operational layer — Team Operations (`operations/`)

Alongside the model zones, an adopter team optionally keeps an **operational layer** — its own decision log and in-flight work — at `organizations/<org>/operations/`. This is the **Team Operations** convention: a sibling folder containing `decisions/` (Architecture Decision Records, `ADR-…`) and `work-items/` (Work Items, `WI-…`), plus a one-screen local README.

`operations/` is **not** a zone. It sits outside `canon` / `field` / `codex`, is not admitted through the zone gates, and its IDs (`ADR-YYYY-MM-DD` or legacy `ADR-NNNN`, `WI-NNNN`) are deliberately outside the canonical TYPE registry. It exists to keep the team's own working artefacts under the same version control and review surface as the model, without leaking into the model.

Team Operations Work Items record what the team itself is doing; a problem, risk, or weakness *about the modelled enterprise* is a model finding, captured as an `ASSESSMENT` in canon. (The former model-side `issues` notation was retired, 2026-06-07.)

Full convention: [`method/06-team-operations.md`](06-team-operations.md). Worked example: [`operations/`](https://github.com/transitrix/acme-corp/tree/main/operations/) in the acme-corp reference repo.

Why multi-tenant: a single repository can hold an entire portfolio of organisations (parent group plus subsidiaries; advisory relationships; multiple business units). Each organisation has full structural isolation while sharing methodology and validators.

### 1.2 Repository mechanics changelog

An optional root `CHANGELOG.md`, outside the model zones, records methodology upgrades, notation/validation coverage changes, and tooling or layout conventions. See [Record repository changes](../guides/how-to-record-repository-changes.md) for a plain convention and complete synthetic example. This log is separate from model-data history, issued-document history and Methodology's own release changelog; it requires no repository-version field.

### 1.3 Optional graph-viewer tooling

**Non-normative recommendation:** If you keep a graph viewer or its setup files in the repository, use `tools/graph-explorer/` relative to the **model root** (the directory containing `transitrix.yaml`). The directory is optional. Keep its contents outside the model zones (`canon/`, `field/`, and `codex/`) and `views/`.

A small README with a version-pinned download link is normally enough. A downloaded standalone viewer can open the model root without residing inside that repository. This convention requires neither a particular viewer nor a checkout, directory creation, tool installation, or candidate release.

---

**Next:** [`03-modelling.md`](03-modelling.md) — how to write elements and relations.

**Last reviewed:** 2026-08-16. Split from the former `01-methodology.md` §4 — see [`method/01-methodology.md`](01-methodology.md) for the redirect. This release restores the `04_technology/` line under `canon/elements/`, missing from the tree since the original was written.
**Status:** Active.
