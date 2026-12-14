---
title: Transitrix — modelling elements and relations
status: active
last_reviewed: 2026-08-16
audience: public
license: MIT
tags: [transitrix, methodology, yaml-dsl, ids, naming]
---

# Modelling elements and relations

> How to write an element and a relation as YAML, and the naming rules that keep them consistent across a repository.

## 1. The YAML DSL

Two file shapes do most of the work: **elements** (objects) and **relations** (connections). Every ID in either shape follows the canonical grammar defined once in [`notations/IDS_AND_REFERENCES.md`](../notations/IDS_AND_REFERENCES.md) §1 — the full-word `TYPE` from the registry, optional middle segments, and a terminal integer with no leading zeros. There is exactly one grammar; the examples below use it consistently, for both element ids and relation ids.

### 1.1 Element template

The simplified examples in §1.1–1.2 illustrate objects and edges; they are
**not canonical authoring templates**. Canonical primitives use `notation`, the
per-TYPE subtype vocabulary and the shared admission/lifecycle envelope; canonical
REL files use `from` / `to` and the local kind enum. Copy the
[primitive contract](../notations/ELEMENT_PRIMITIVES.md) or
[canonical REL schema](../notations/elements/17-relations.md)
when authoring. `ApplicationComponent`, `source` / `target` and `Access` below
are conceptual illustration labels, not newly admitted canonical values.
No parser conversion is implied. For comparisons and exchange claims use the
[Semantic Standards Profile](semantic-standards-profile.md) and its linked register.

```yaml
id: "APPLICATION-ORDERS-1"          # TYPE-DOMAIN-INTEGER, uppercase, hyphens only, no leading zeros
name: "Order API"                   # Human-readable name
type: "ApplicationComponent"        # ArchiMate 3.2 type
layer: "Application"                # Motivation | Business | Application | Technology
metadata:
  status: "Active"                  # Draft | Active | Deprecated
  owner: "firstname.lastname"
  created_at: "2026-05-08"
  updated_at: "2026-05-08"
properties:
  description: "REST API for order management"
  criticality: "High"               # Critical | High | Medium | Low
  # Type-specific properties go here
```

The element file describes the object itself. It does **not** describe its relations. Putting relations in their own files (§1.2) keeps files small, diffs clean, and graph analysis straightforward. The full envelope a canonical element carries — admission record, lifecycle — is defined in [`notations/CONTRACT.md`](../notations/CONTRACT.md) §6–7; the fields shown above are the ones this template is about, not the complete list.

### 1.2 Relation template

A relation id uses the same grammar as an element id, under the `REL` TYPE — stated once, here: `REL-[<middle segment(s)>-]<INTEGER>`.

```yaml
notation: relation
id: REL-ORDERS-1
type: uses
from: APPLICATION-ORDERS-1
to: TECHNOLOGY_SERVICE-POSTGRES-1
zone: canon
admitted_at: "2026-05-28"
admitted_by: "v.korobeinikov"
gate_checks:
  uniqueness: pass
  consistency: pass
  completeness: pass
valid_from: "2026-05-28"
valid_to: null
```

Store as `canon/relations/REL-ORDERS-1.yaml`. This canonical `uses` example
records application consumption, not ArchiMate Access. Both endpoints must be
independently admitted, correctly typed canon primitives whose lifetimes contain
the entire REL window; null end requires unbounded endpoint ends. Record gate
passes only after checking them. Admission date is not the validity start.

Notation-specific inline references hold within their host's lifetime; RELs have
independent windows. Report scope and view membership select what is shown, not
canonical links. These representations are not interchangeable. Atomicity rejects
embedded `relations` sections, not permitted inline reference fields. No parser
conversion or inline `technology_services[]` support is implied. §1.1 remains a
simplified conceptual element illustration, not a canonical template; the uses
example here supersedes the introductory qualification's reference to Access below.

## 2. Naming conventions

Consistency in names is a small thing that pays back daily during diff review and search. The canonical ID grammar and the full TYPE registry live in [`notations/IDS_AND_REFERENCES.md`](../notations/IDS_AND_REFERENCES.md); the fuller naming and best-practice checklist is [`notations/CONVENTIONS.md`](../notations/CONVENTIONS.md). This section states only what those two don't already own: file- and folder-naming case conventions.

| Item | Format | Examples |
| --- | --- | --- |
| YAML element files | `<ID>.yaml` (the ID itself, `UPPER_SNAKE_CASE`-compatible) | `GOAL-REVENUE-1.yaml`, `APPLICATION-ORDERS-1.yaml` |
| Documentation | `kebab-case.md` | `getting-started.md`, `project-rules.md` |
| Organisation folders | `snake_case` | `acme_corp`, `tech_innovations` |

### 2.1 Element and relation id prefixes

The canonical ID grammar and the full TYPE registry (`DRIVER`, `GOAL`, `ACTOR`, `CAPABILITY-V…`, `REQUIREMENT`, `REL`, …) are defined once in [`notations/IDS_AND_REFERENCES.md`](../notations/IDS_AND_REFERENCES.md). Refer to it rather than to a local prefix list — a duplicate would drift from the registry. Do not use an abbreviated TYPE (`APP`, `PROC`, `REQ`, …) anywhere in this repository or an adopter's canon — the grammar has one form, shown in §1 above.

### 2.2 Mandatory metadata

Every element carries the admission record and lifecycle fields defined in [`notations/CONTRACT.md`](../notations/CONTRACT.md) §6–7. The illustrative subset most often hand-authored:

```yaml
metadata:
  status: "Draft"                # Draft | Active | Deprecated
  owner: "firstname.lastname"
  created_at: "2026-05-03"
  updated_at: "2026-05-03"
  tags: ["tag1", "tag2"]
```

`tools/lint.py` warns, rather than blocks, when `metadata.status` is `Active` or `Production` without `metadata.owner`. This illustrative metadata subset does not replace canonical admission/lifecycle fields.

---

**See also:**
- [`guides/how-a-release-records-the-systems-it-was-assembled-on.md`](../guides/how-a-release-records-the-systems-it-was-assembled-on.md) — authoring `assembled_on` relations to freeze a release's build environment
- [`notations/elements/17-relations.md`](../notations/elements/17-relations.md) §3 — the full relation-type enum and semantics

**Next:** [`04-notations.md`](04-notations.md) — how to express different aspects of an enterprise.

**Last reviewed:** 2026-08-16. Split from the former `01-methodology.md` §5 and §9 — see [`method/01-methodology.md`](01-methodology.md) for the redirect. §3a (the ArchiMate vocabulary reference table) is dropped in favour of [`notations/IDS_AND_REFERENCES.md`](../notations/IDS_AND_REFERENCES.md), the canonical ID authority it already pointed to. This release also corrects the element and relation ID examples, which previously mixed the canonical full-word grammar with a second, abbreviated form the naming rules explicitly forbade — every example now uses the one canonical grammar.
**Status:** Active.
