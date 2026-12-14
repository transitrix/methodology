#!/usr/bin/env python3
"""Windows legacy-code-page regression test for tools/lint.py.

The script prints non-ASCII status glyphs straight to stdout/stderr.
Under a legacy Windows console code page (e.g. cp1252 — the default when
stdout isn't a UTF-8-configured terminal), that used to crash mid-report with
a UnicodeEncodeError, even on a fully valid repo. Forces PYTHONIOENCODING to a
legacy code page for the subprocess so the regression reproduces
deterministically on any OS, and drives the script down its happy, error, and
warning-reporting paths so all of the glyphs are exercised, not just the
easy ones.

Run:  python tools/tests/test_lint_encoding.py
Exit: 0 = all checks pass; 1 = a check failed.
"""

import os
import shutil
import subprocess
import sys
import tempfile

REPO_ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
LINT = os.path.join(REPO_ROOT, "tools", "lint.py")
LEGACY_CODE_PAGE = "cp1252"

_failures = []


def check(cond, msg):
    if not cond:
        _failures.append(msg)
    return cond


def _legacy_env():
    env = dict(os.environ)
    env["PYTHONIOENCODING"] = LEGACY_CODE_PAGE
    return env


def _write(path, content):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "w", encoding="utf-8") as fh:
        fh.write(content)


def _decode(raw_bytes):
    return raw_bytes.decode("utf-8", errors="replace")


def _run(script, *args, env_root=None):
    env = _legacy_env()
    if env_root is not None:
        env["REPO_ROOT"] = env_root
    r = subprocess.run([sys.executable, script, *args], capture_output=True, env=env)
    return r.returncode, _decode(r.stdout) + _decode(r.stderr)


# ── lint.py: clean repo — happy path (search/scan/check/summary/pass glyphs) ─

def check_lint_clean():
    work = tempfile.mkdtemp(prefix="lint-encoding-clean-")
    try:
        _write(os.path.join(work, "canon", "elements", "app.yaml"), "id: APP-1\nname: Test App\n")
        code, out = _run(LINT, env_root=work)
        check(code == 0, f"lint.py clean repo: expected exit 0, got {code}: {out}")
        check("UnicodeEncodeError" not in out, f"lint.py clean repo crashed on encoding: {out}")
        check("PASSED" in out, f"lint.py clean repo: missing success report: {out}")
    finally:
        shutil.rmtree(work, ignore_errors=True)


# ── lint.py: atomicity violation — error-reporting path ─────────────────────

def check_lint_error():
    work = tempfile.mkdtemp(prefix="lint-encoding-error-")
    try:
        _write(
            os.path.join(work, "canon", "elements", "app.yaml"),
            "id: APP-1\nname: Test App\nrelations:\n  - REL-1\n",
        )
        code, out = _run(LINT, env_root=work)
        check(code == 1, f"lint.py error repo: expected exit 1, got {code}: {out}")
        check("UnicodeEncodeError" not in out, f"lint.py error repo crashed on encoding: {out}")
        # Phase 3+ errors are only counted, not detailed, in the final summary
        # (a separate pre-existing gap — see PR description) — assert on what
        # the script actually prints today.
        check("Validation FAILED" in out, f"lint.py error repo: missing error report: {out}")
    finally:
        shutil.rmtree(work, ignore_errors=True)


# ── lint.py: policy warning — warning-reporting path ─────────────────────────

def check_lint_warning():
    work = tempfile.mkdtemp(prefix="lint-encoding-warning-")
    try:
        _write(
            os.path.join(work, "canon", "elements", "app.yaml"),
            "id: APP-1\nname: Test App\nmetadata:\n  status: Active\n",
        )
        code, out = _run(LINT, env_root=work)
        check(code == 0, f"lint.py warning repo: expected exit 0, got {code}: {out}")
        check("UnicodeEncodeError" not in out, f"lint.py warning repo crashed on encoding: {out}")
        check("POLICY" in out, f"lint.py warning repo: missing warning report: {out}")
    finally:
        shutil.rmtree(work, ignore_errors=True)


# ── lint.py: referential integrity — relation missing 'to' ────────────────────

def check_lint_rel_missing_to():
    work = tempfile.mkdtemp(prefix="lint-encoding-rel-missing-to-")
    try:
        _write(
            os.path.join(work, "canon", "elements", "app.yaml"),
            "id: APP-1\nname: Test App\n",
        )
        _write(
            os.path.join(work, "canon", "relations", "rel1.yaml"),
            "id: REL-1\nfrom: APP-1\n",
        )
        code, out = _run(LINT, env_root=work)
        check(code == 1, f"lint.py rel missing 'to': expected exit 1, got {code}: {out}")
        check("UnicodeEncodeError" not in out, f"lint.py rel missing 'to' crashed on encoding: {out}")
        check("missing required 'to' field" in out, f"lint.py rel missing 'to': expected error message: {out}")
    finally:
        shutil.rmtree(work, ignore_errors=True)


# ── lint.py: referential integrity — relation with missing target element ─────

def check_lint_rel_missing_target_element():
    work = tempfile.mkdtemp(prefix="lint-encoding-rel-missing-elem-")
    try:
        _write(
            os.path.join(work, "canon", "elements", "app.yaml"),
            "id: APP-1\nname: Test App\n",
        )
        _write(
            os.path.join(work, "canon", "relations", "rel1.yaml"),
            "id: REL-1\nfrom: APP-1\nto: APP-999\n",
        )
        code, out = _run(LINT, env_root=work)
        check(code == 1, f"lint.py rel bad target: expected exit 1, got {code}: {out}")
        check("UnicodeEncodeError" not in out, f"lint.py rel bad target crashed on encoding: {out}")
        check("Target element 'APP-999' not found" in out, f"lint.py rel bad target: expected error message: {out}")
    finally:
        shutil.rmtree(work, ignore_errors=True)


# ── lint.py: referential integrity — relation with deprecated 'source' field ───

def check_lint_rel_deprecated_source():
    work = tempfile.mkdtemp(prefix="lint-encoding-rel-deprecated-source-")
    try:
        _write(
            os.path.join(work, "canon", "elements", "app.yaml"),
            "id: APP-1\nname: Test App\n",
        )
        _write(
            os.path.join(work, "canon", "relations", "rel1.yaml"),
            "id: REL-1\nsource: APP-1\ntarget: APP-1\n",
        )
        code, out = _run(LINT, env_root=work)
        check(code == 1, f"lint.py deprecated source: expected exit 1, got {code}: {out}")
        check("UnicodeEncodeError" not in out, f"lint.py deprecated source crashed on encoding: {out}")
        check("deprecated" in out.lower(), f"lint.py deprecated source: expected deprecation error: {out}")
    finally:
        shutil.rmtree(work, ignore_errors=True)


def main():
    check_composition_contract()
    check_lint_clean()
    check_lint_error()
    check_lint_warning()
    check_lint_rel_missing_to()
    check_lint_rel_missing_target_element()
    check_lint_rel_deprecated_source()

    if _failures:
        # Use errors="replace" to handle emoji in captured output under legacy encoding
        for stream in (sys.stdout, sys.stderr):
            if hasattr(stream, "reconfigure"):
                stream.reconfigure(encoding="utf-8", errors="replace")
        print(f"FAIL: {len(_failures)} check(s) failed:")
        for f in _failures:
            print(f"  - {f}")
        return 1
    print("PASS: all encoding regression checks passed.")
    return 0


def check_composition_contract():
    """Candidate 1 oracle; spec baseline 7b5f65a96fbf42a0ee01966dad6d02c17e807a21."""
    import importlib.util
    import yaml
    spec = importlib.util.spec_from_file_location('composition_lint', LINT)
    module = importlib.util.module_from_spec(spec)
    sys.modules[spec.name] = module
    spec.loader.exec_module(module)
    crm, ops = 'APPLICATION-CRM-1', 'APPLICATION-OPERATIONS-1'
    imp, parser, dedup = ['APPLICATION_COMPONENT-' + n + '-1' for n in ('IMPORT', 'CSV-PARSER', 'DEDUPLICATION')]
    def record(i):
        return dict(id=i, zone='canon', admitted_at='2026-01-01', admitted_by='synthetic',
                    gate_checks=dict.fromkeys(('uniqueness', 'consistency', 'completeness'), 'pass'),
                    valid_from='2026-01-01', valid_to=None)
    elements = [record(i) for i in (crm, ops, imp, parser, dedup)]
    def edge(n, a, b, start='2026-01-01', end=None):
        r = record('REL-SYN-' + str(n))
        r.update(type='composition', valid_from=start, valid_to=end, **{'from': a, 'to': b})
        return r
    relations = [edge(1, crm, imp, end='2026-04-15'), edge(2, ops, imp, '2026-04-16'), edge(3, imp, parser), edge(4, crm, dedup)]
    with tempfile.TemporaryDirectory() as root:
        for folder, records in [('elements', elements), ('relations', relations)]:
            for r in records:
                _write(os.path.join(root, 'canon', folder, r['id'] + '.yaml'), yaml.safe_dump(r))
        lint = module.TransitrixLinter(root)
        lint._load_elements()
        lint._load_relations()
        check(not lint._composition_graph()[0], 'baseline composition')
        for day, owner, rid in [('2026-04-15', crm, 'REL-SYN-1'), ('2026-04-16', ops, 'REL-SYN-2'), ('2026-04-17', ops, 'REL-SYN-2')]:
            check(lint.composition(imp, day, True)['items'] == [dict(id=owner, relations=[rid])], 'reverse ' + day)
            expected = [dict(id=imp, relations=[rid])] + ([dict(id=dedup, relations=['REL-SYN-4'])] if owner == crm else [])
            check(lint.composition(owner, day)['items'] == sorted(expected, key=lambda x: x['id']), 'forward ' + day)
            check(lint.composition(imp, day)['items'] == [dict(id=parser, relations=['REL-SYN-3'])], 'parser stable')
        for start, witness in [('2026-04-15', '2026-04-15'), ('2026-04-17', '2026-04-16')]:
            lint.relations['REL-SYN-2']['valid_from'] = start
            issues = lint._composition_graph()[0]
            check(any(d['code'] == 'SCHEMA_INVALID' and d['witness'] == witness for d in issues), 'transfer diagnostic')
            check(not lint.composition(imp, witness)['items'], 'no arbitrary parent')
        check(any(d['witness'] == '2026-04-16' and d['path'] == 'composition.parent_coverage'
                  and set(d['relations']) == {'REL-SYN-1', 'REL-SYN-2'}
                  and {imp, crm, ops} <= set(d['ids']) for d in issues), 'gap bounding evidence')
        lint.relations['REL-SYN-2']['valid_from'] = '2026-04-16'
        del lint.relations['REL-SYN-3']
        check(any(d['ids'] == [parser] and d['witness'] == '2026-01-01'
                  and d['expected'] == 'exactly one parent' and d['actual'] == 0
                  for d in lint._composition_graph()[0]), 'admitted orphan')
        lint.elements[parser]['zone'] = 'draft'
        check(not lint._composition_graph()[0], 'draft parentlessness')
        lint.elements[parser]['zone'] = 'canon'
        lint.relations = {r['id']: r for r in [edge(10, crm, imp, end='2026-04-15'), edge(11, imp, parser, end='2026-04-15'), edge(12, crm, parser, '2026-04-16'), edge(13, parser, imp, '2026-04-16'), edge(14, crm, dedup)]}
        check(not lint._composition_graph()[0], 'disjoint reversal complete coverage')
        import copy
        baseline_elements = copy.deepcopy(lint.elements)
        baseline_relations = copy.deepcopy(lint.relations)
        def negative(label, mutate, code, ids, rels, witness):
            lint.elements = copy.deepcopy(baseline_elements)
            lint.relations = copy.deepcopy(baseline_relations)
            mutate()
            diagnostics = lint._composition_graph()[0]
            check(any(d['code'] == code and set(ids) <= set(d['ids'])
                      and set(rels) <= set(d['relations']) and d['witness'] == witness
                      and d['path'] and 'expected' in d and 'actual' in d
                      for d in diagnostics), label + ': diagnostic evidence')
            result = lint.composition(imp, witness, True)
            check(not result['complete'] and not result['items'], label + ': fail closed')
        def change_edge(**fields):
            lint.relations['REL-SYN-10'].update(fields)
        for label, target in [('unresolved', 'APPLICATION_COMPONENT-MISSING-1'),
                              ('wrong type', crm)]:
            negative(label, lambda target=target: change_edge(to=target), 'REL-002',
                     [crm, target], ['REL-SYN-10'], '2026-01-01')
        negative('unadmitted', lambda: lint.elements[crm].update(zone='draft'),
                 'REL-002', [crm, imp], ['REL-SYN-10'], '2026-01-01')
        negative('self link', lambda: change_edge(**{'from': imp}), 'SCHEMA_INVALID',
                 [imp], ['REL-SYN-10'], '2026-01-01')
        for label, source in [('duplicate', crm), ('concurrent parents', ops)]:
            negative(label, lambda source=source: lint.relations.update(
                {'REL-SYN-99': edge(99, source, imp, end='2026-04-15')}),
                'SCHEMA_INVALID', [imp, crm, source], ['REL-SYN-10', 'REL-SYN-99'], '2026-01-01')
        negative('finite endpoint', lambda: lint.elements[imp].update(valid_to='2026-04-14'),
                 'REL-003', [crm, imp], ['REL-SYN-10'], '2026-01-01')
        negative('historical tail', lambda: lint.elements[imp].update(valid_from=None),
                 'SCHEMA_INVALID', [imp], ['REL-SYN-10', 'REL-SYN-13'], '0001-01-01')
        negative('future tail', lambda: lint.relations['REL-SYN-13'].update(valid_to='2027-01-01'),
                 'SCHEMA_INVALID', [imp], ['REL-SYN-10', 'REL-SYN-13'], '2027-01-02')
        negative('unbounded containment', lambda: change_edge(valid_from=None),
                 'REL-003', [crm, imp], ['REL-SYN-10'], '0001-01-01')
        def cycle():
            lint.relations = {r['id']: r for r in
                [edge(20, imp, parser), edge(21, parser, dedup), edge(22, dedup, imp)]}
        negative('three component cycle', cycle, 'SCHEMA_INVALID',
                 [imp, parser, dedup], ['REL-SYN-20', 'REL-SYN-21', 'REL-SYN-22'], '2026-01-01')
        chain = ['APPLICATION_COMPONENT-DEEP-' + str(i)
                 for i in range(sys.getrecursionlimit() + 50)]
        lint.elements = {i: record(i) for i in [crm] + chain}
        lint.relations = {r['id']: r for r in
                          [edge(i, a, b) for i, (a, b) in
                           enumerate(zip([crm] + chain, chain))]}
        check(not lint._composition_graph()[0], 'deep valid chain')
        check(lint.composition(chain[-1], '2026-01-01', True)['complete'],
              'deep valid chain retrieval')
        lint.relations['REL-SYN-0']['from'] = chain[-1]
        diagnostics = lint._composition_graph()[0]
        check(any(d['expected'] == 'acyclic ownership'
                  and set(d['ids']) == set(chain)
                  and set(d['relations']) == set(lint.relations)
                  and d['witness'] == '2026-01-01' for d in diagnostics),
              'deep cycle evidence')
        result = lint.composition(chain[-1], '2026-01-01', True)
        check(not result['complete'] and not result['items'], 'deep cycle fail closed')
        revision = subprocess.run(['git', '-C', REPO_ROOT, 'rev-parse', 'HEAD'],
                                  capture_output=True, text=True, check=True).stdout.strip()
        print('Unreleased composition candidate-contract-1 assertions completed; '
              f'Methodology head {revision}; '
              'spec blob dfc8ffc2e1b7dc6b8aa50236dfa03ea8ce70d181')

if __name__ == "__main__":
    sys.exit(main())
