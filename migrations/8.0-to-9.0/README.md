# Methodology 8.0 → 9.0 migration — review candidate

This recipe prepares a separately reviewed next-MAJOR release. It does not publish a release, run intake, upgrade an adopter or promise Studio support. Previous released version: v8.0.0. The complete release includes all accepted changes since v8.0.0; review the companion release inventory before adoption.

## Compatibility and manual review

- Adding `composition` to the closed REL vocabulary requires MAJOR, even when previously valid model fields need no rewrite. A standalone APPLICATION_COMPONENT is independently addressable; an admitted component requires exactly one effective composite parent for its entire inclusive lifetime. Proposed parentlessness is permitted. Transfer changes dated REL records, never component identity/source.
- Preserve existing records, dates, evidence, unknown data and diagnostic history. No automatic conversion of APPLICATION to component, containment inference, parent selection or composition insertion is authorised. Existing data that conflicts with the new contract requires an explicit evidence-backed modelling decision.
- Review all other landed changes, including Knowledge Store source descriptors under `sources/` and retained originals, ReqIF metadata integrity, shared diagram-color settings and HTML-to-PDF adapter boundaries. This pin-only recipe cannot perform their semantic/data migrations. Keep original evidence and follow the source-specific instructions; do not silently move or delete unknown content.
- Align specs/vocabulary, skill bundle, ingest CLI/PRESETS_VERSION and vendored whole-repository validator via the approved adopter upgrade procedure. The manifest pin alone does not align tooling. Studio's existing release is not qualified for the new contract by this Methodology release; do not update its shipped defaults or bypass vocabulary drift checks.

## Mechanical transform

Node20+, no added dependencies. The reviewed 7→8 pin-only mechanism is adapted to 8→9. It accepts one unambiguous root source/target pin, preserves quote style/comments/line endings and refuses unknown/duplicate pins and symlink manifests. All model bytes remain unchanged. Dry-run and a repeated application are non-mutating.

```
node migrations/8.0-to-9.0/codemod.mjs --dry-run /path/to/model
node migrations/8.0-to-9.0/codemod.mjs /path/to/model
node migrations/8.0-to-9.0/validate.mjs /path/to/model
```

The postcheck proves only the structural pin transform. Run the release-qualified whole-repository validator and applicable file/graph checks on preserved data, review warnings and unsupported areas, and run repo-check with the aligned ingest CLI. Never treat pin-only PASS as conformance or blanket compatibility. No native Studio diagram, UI search/navigation or application-population support is certified here.

## Verification

Run `node --test migrations/8.0-to-9.0/test.mjs` for the pin-transform positive and negative fixtures. Run `python tools/tests/test_lint_encoding.py` from a real checkout for the complete composition/encoding suite and its Git revision receipt. Run all applicable source and release checks on the final candidate commit. Pin-transform success does not qualify every adopter or Studio.
