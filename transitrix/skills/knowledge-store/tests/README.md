# Knowledge Store skill tests

Deterministic integrity guard for the Knowledge Store quality gates reference
implementation (`patterns/knowledge-store.md` §Quality gates).

| Script | Purpose | When |
|---|---|---|
| `test_knowledge_store_integrity.py` | Runs `tools/knowledge_store_lint.py` on fixtures; asserts KS-001..020 behaviour and 6.0 migration compatibility | Every PR touching the skill, linter, or pattern doc; CI job `knowledge-store-lint-test` |

Fixtures live under `fixtures/valid/` — a minimal OKF single-repo MVP bundle with one source-document and two linked knowledge objects.

Run locally with Node.js ≥20 and Python 3:

```bash
pip install pyyaml
python transitrix/skills/knowledge-store/tests/test_knowledge_store_integrity.py
```

## Installed-artifact qualification

Run `npm --prefix packages/ingest-cli run qualify` from the candidate checkout;
retain its complete output with the commit and working-tree diff. Requires npm,
Git, Node >=20, Python 3, PyYAML and local v8.0.0 history. Missing historical
artifacts are blockers, not skips. The test installs a locally packed candidate
preflight and records package/hash identities, copied skill/linter identities,
commands and expected/actual results. Historical tools are exact source
snapshots, not qualified registry packages.

Obtain matched Methodology Ingest preflight, Knowledge Store skill and linter
before moving source cards or validating the migrated layout. Preserve explicit
legacy redirects. Update the separately vendored whole-repository validator as
required. This does not establish support in Studio's separately released CLI.

The supplied project-standard receipt for source head
`c58fea93122e518f7beaf5b70185be5ed8578a13` reports success. It does not establish
that the installed-artifact qualification or the intake-profile and Knowledge
Store integrity suites ran. After applying this increment, the runner must run
project-standard again on the resulting exact head, plus:

```bash
npm --prefix packages/ingest-cli run qualify
```

Retain the complete command, stdout, stderr and exit status (including failed
runs), the resulting Git head and working-tree diff with the test diagnostics.
The qualification command runs both suites; expected success is exit 0, not
merely a successful package build. Qualification and independent review of that
exact head remain gates; no release readiness or adoption is inferred here.
The Node tool-drift failure below is historical troubleshooting, not the current
project-standard result. If it recurs, its next owner is the sealed runner owner.

For runner triage, run `npm --prefix packages/ingest-cli run diagnose:tools`
in the failing runner environment. This standalone diagnostic does not require
historical artifacts or execute qualification: it reports the resolved Node
executable, byte-level SHA-256, version and PATH. Compare that identity with the
sealed runner's approved Node pin before restoring the binary or reconciling
the pin. Retain both identities and rerun project-standard and qualification;
the diagnostic neither changes the pin nor bypasses its assertion.

If the sealed check uses an absolute Node path, pass that exact path explicitly:
`npm --prefix packages/ingest-cli run diagnose:tools -- /absolute/path/to/node`.
`requested_candidates` hashes those files without executing them; compare its
entry with the active runtime, `npm_node_identity`, and PATH candidates to
distinguish an npm-selected runtime from the sealed runner's runtime. Obtain
the approved path and digest from the runner owner; a matching version string
alone does not satisfy the byte-level pin.

When the check fails before Node can start, do not bootstrap triage through
npm. Run this from the checkout in the failing check's environment (same PATH
and user). Append the runner owner's exact sealed Node path after `-` if known:

```bash
/usr/bin/python3 -I - /usr/bin/node /usr/local/bin/node <<'PY'
import hashlib
import json
import os
from pathlib import Path
import shutil
import sys

paths = [shutil.which("node"), *sys.argv[1:]]
paths += [str(Path(p or ".") / "node") for p in os.get_exec_path()]
records = []
for value in dict.fromkeys(paths):
    record = {"path": value}
    try:
        if value is None:
            raise FileNotFoundError("node not found on PATH")
        executable = Path(value).resolve(strict=True)
        record.update(executable=str(executable),
                      sha256=hashlib.sha256(executable.read_bytes()).hexdigest())
    except OSError as error:
        record["error"] = str(error)
    records.append(record)
print(json.dumps({"PATH": os.environ.get("PATH"), "candidates": records}, indent=2))
PY
```

