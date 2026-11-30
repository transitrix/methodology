import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, readFile, readdir, rm, symlink, chmod } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { checkIntakeProfile, selectIntakeProfile } from './intake-profile.mjs';
import { scaffoldIntake } from './intake.mjs';

const cli = fileURLToPath(new URL('../ingest.mjs', import.meta.url));
const profileCli = fileURLToPath(new URL('../intake-profile.mjs', import.meta.url));
const repo = fileURLToPath(new URL('../../../', import.meta.url));
const git = (root, ...args) => spawnSync('git', ['-C', root, ...args], { encoding: 'utf8' });
async function workspace(t) {
  const root = await mkdtemp(join(tmpdir(), 'intake-profile-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  assert.equal(git(root, 'init', '-q').status, 0);
  // Isolate test ignore rules from developer machine configuration.
  assert.equal(git(root, 'config', 'core.excludesFile', '/dev/null').status, 0);
  return root;
}
async function put(root, path, text = '') {
  await mkdir(join(root, path, '..'), { recursive: true });
  await writeFile(join(root, path), text);
}
async function snapshot(root) {
  const result = {};
  async function walk(dir) {
    for (const entry of await readdir(join(root, dir), { withFileTypes: true })) {
      if (entry.name === '.git') continue;
      const path = join(dir, entry.name);
      result[path] = entry.isDirectory() ? 'directory' : (await readFile(join(root, path))).toString('base64');
      if (entry.isDirectory()) await walk(path);
    }
  }
  await walk('');
  return result;
}
const okf = '---\ntype: source-document\nsource: original.md\n---\nSource summary\n';

test('empty selection is explicit, read-only check stays read-only, scaffold is idempotent', async t => {
  const root = await workspace(t);
  const before = await snapshot(root);
  await checkIntakeProfile(root, 'ingest');
  await checkIntakeProfile(root, 'knowledge-store');
  assert.deepEqual(await snapshot(root), before);
  await scaffoldIntake(root);
  const after = await snapshot(root);
  await scaffoldIntake(root);
  assert.deepEqual(await snapshot(root), after);
  assert.equal(JSON.parse(await readFile(join(root, '_intake/profile.json'))).profile, 'ingest');
  await assert.rejects(selectIntakeProfile(root, 'knowledge-store'), /profile conflict/);
  assert.deepEqual(await snapshot(root), after);
});

test('OKF selection refuses ingest setup and preserves source and original bytes', async t => {
  const root = await workspace(t);
  await selectIntakeProfile(root, 'knowledge-store');
  await put(root, '_intake/processed/source.md', okf);
  await put(root, '_intake/originals/source.txt', 'retained original');
  const before = await snapshot(root);
  await checkIntakeProfile(root, 'knowledge-store');
  const run = spawnSync(process.execPath, [cli, 'scaffold-intake', root], { encoding: 'utf8' });
  assert.equal(run.status, 2);
  assert.match(run.stderr, /separate workspaces/);
  assert.deepEqual(await snapshot(root), before);
});

for (const [path, content, requested] of [
  ['_intake/processed/source.md', okf, 'ingest'],
  ['sources/source.md', okf, 'ingest'],
  ['knowledge/index.md', '# Knowledge', 'ingest'],
  ['_intake/originals/source.txt', 'original', 'ingest'],
  ['_intake/drafts/draft.md', 'draft', 'ingest'],
  ['_intake/log.md', 'log', 'ingest'],
  ['_intake/processing/candidate.yaml', 'pending', 'knowledge-store'],
  ['_intake/snapshots/regulation.txt', 'raw', 'knowledge-store'],
  ['operations/config/scan-sources.yaml', 'sources: []', 'knowledge-store'],
  ['_intake/processed/raw.txt', 'raw', 'knowledge-store'],
  ['_intake/unknown/data', 'unknown', 'ingest'],
]) test(`legacy evidence ${path} refuses ${requested} without writes`, async t => {
  const root = await workspace(t);
  await put(root, path, content);
  const before = await snapshot(root);
  await assert.rejects(selectIntakeProfile(root, requested), /profile conflict/);
  assert.deepEqual(await snapshot(root), before);
});

test('mixed evidence refuses both profiles even with a matching marker', async t => {
  const root = await workspace(t);
  await selectIntakeProfile(root, 'ingest');
  await put(root, '_intake/processed/source.md', okf);
  await put(root, '_intake/processing/raw.txt', 'raw');
  const before = await snapshot(root);
  for (const profile of ['ingest', 'knowledge-store']) {
    await assert.rejects(selectIntakeProfile(root, profile), /profile conflict/);
  }
  assert.deepEqual(await snapshot(root), before);
});

for (const [path, ignore] of [
  ['.gitignore', '_intake/processed/*\n'],
  ['_intake/.gitignore', 'processed/\n'],
  ['_intake/processed/.gitignore', '*.md\n'],
  ['.git/info/exclude', '_intake/processed/**\n'],
]) test(`OKF refuses effective ignore rules in ${path}`, async t => {
  const root = await workspace(t);
  await put(root, '_intake/processed/source.md', okf);
  await put(root, path, ignore);
  const before = await snapshot(root);
  await assert.rejects(selectIntakeProfile(root, 'knowledge-store'), /profile conflict/);
  assert.deepEqual(await snapshot(root), before);
});

test('new layout checks source cards without reserving an unused legacy directory', async t => {
  const root = await workspace(t);
  await put(root, '.gitignore', '_intake/processed/\n');
  await checkIntakeProfile(root, 'knowledge-store');
  await put(root, 'sources/team/source.md', okf);
  await checkIntakeProfile(root, 'knowledge-store');
  await put(root, 'sources/team/.gitignore', '*.md\n');
  await assert.rejects(checkIntakeProfile(root, 'knowledge-store'), /would be ignored/);
});

test('Knowledge Store refuses an ignored uploaded original beside its card', async t => {
  const root = await workspace(t);
  await put(root, 'sources/interview.md', okf);
  await put(root, 'sources/interview.original.pdf', 'original bytes');
  await checkIntakeProfile(root, 'knowledge-store');
  await put(root, '.gitignore', '*.pdf\n');
  await assert.rejects(checkIntakeProfile(root, 'knowledge-store'), /uploaded originals would be ignored/);
});

test('legacy redirects count as Knowledge Store evidence and remain visible', async t => {
  const root = await workspace(t);
  await put(root, 'sources/source.md', okf);
  await put(root, '_intake/processed/source.md',
    '---\ntype: source-redirect\nredirect_to: /sources/source.md\n---\n');
  await checkIntakeProfile(root, 'knowledge-store');
  await assert.rejects(checkIntakeProfile(root, 'ingest'), /knowledge-store evidence/);
  await put(root, '.gitignore', '_intake/processed/\n');
  await assert.rejects(checkIntakeProfile(root, 'knowledge-store'), /would be ignored/);
});

test('Git negation permits OKF; ignored tracked records are still refused', async t => {
  const root = await workspace(t);
  await put(root, '.gitignore', '_intake/processed/*\n!_intake/processed/*.md\n');
  await put(root, '_intake/processed/source.md', okf);
  assert.equal(git(root, 'add', '_intake/processed/source.md').status, 0);
  await checkIntakeProfile(root, 'knowledge-store');
  await put(root, '.gitignore', '_intake/processed/source.md\n');
  await assert.rejects(checkIntakeProfile(root, 'knowledge-store'), /would be ignored/);
});

test('invalid marker, unknown selection, and symlink fail closed', async t => {
  const root = await workspace(t);
  await assert.rejects(selectIntakeProfile(root, 'unknown'), /Choose --profile/);
  await put(root, '_intake/profile.json', '{broken');
  await assert.rejects(selectIntakeProfile(root, 'ingest'));
  await rm(join(root, '_intake/profile.json'));
  await mkdir(join(root, 'elsewhere'));
  await symlink(join(root, 'elsewhere'), join(root, '_intake/processed'));
  await assert.rejects(scaffoldIntake(root), /symlink/);
  assert.deepEqual(await readdir(join(root, 'elsewhere')), []);
});

for (const profile of ['ingest', 'knowledge-store']) {
  for (const tracked of [false, true]) test(`${profile} refuses an ignored ${tracked ? 'tracked' : 'new'} marker without writes`, async t => {
    const root = await workspace(t);
    await put(root, '_intake/inbox/source.txt', 'retain these bytes');
    if (tracked) {
      await selectIntakeProfile(root, profile);
      assert.equal(git(root, 'add', '_intake/profile.json').status, 0);
    }
    await put(root, '.gitignore', '_intake/profile.json\n');
    const before = await snapshot(root);
    await assert.rejects(checkIntakeProfile(root, profile), /profile marker would be ignored/);
    await assert.rejects(selectIntakeProfile(root, profile), /profile marker would be ignored/);
    assert.deepEqual(await snapshot(root), before);
  });

  test(`${profile} permits an explicitly unignored marker`, async t => {
    const root = await workspace(t);
    await put(root, '.gitignore', '_intake/*.json\n!_intake/profile.json\n');
    await selectIntakeProfile(root, profile);
    assert.equal(JSON.parse(await readFile(join(root, '_intake/profile.json'))).profile, profile);
  });

  test(`${profile} selection requires Git visibility verification`, async t => {
    const root = await workspace(t);
    await rm(join(root, '.git'), { recursive: true });
    await assert.rejects(selectIntakeProfile(root, profile), /Git workspace/);
    assert.deepEqual(await readdir(root), []);
  });
}

test('reg-intel daily driver refuses OKF before invoking hooks or its CLI', async t => {
  const root = await workspace(t);
  await selectIntakeProfile(root, 'knowledge-store');
  const bin = join(root, 'bin');
  await mkdir(bin);
  const launcher = join(bin, 'transitrix-intake-profile');
  const quote = value => "'" + value.replaceAll("'", "'\\''") + "'";
  await writeFile(launcher, `#!/bin/sh\nexec ${quote(process.execPath)} ${quote(profileCli)} \"$@\"\n`);
  await chmod(launcher, 0o755);
  const before = await snapshot(root);
  const run = spawnSync('bash', [join(repo, 'transitrix/skills/reg-intel/templates/reg-intel-daily.sh'), root], {
    encoding: 'utf8', env: { ...process.env, PATH: `${bin}:${process.env.PATH}` },
  });
  assert.equal(run.status, 2);
  assert.match(run.stderr, /profile conflict/);
  assert.deepEqual(await snapshot(root), before);
});

for (const conflict of [null, 'ignored-marker', 'OKF-record']) {
  test(`legacy daily driver selects before its CLI or refuses unchanged: ${conflict || 'compatible'}`, async t => {
    const root = await workspace(t);
    await put(root, 'operations/config/scan-sources.yaml', 'sources: []\n');
    await put(root, '_intake/inbox/raw.txt', 'retained input');
    if (conflict === 'ignored-marker') await put(root, '.gitignore', '_intake/profile.json\n');
    if (conflict === 'OKF-record') await put(root, '_intake/processed/source.md', okf);
    const bin = join(root, 'bin');
    const quote = value => "'" + value.replaceAll("'", "'\\''") + "'";
    await put(root, 'bin/transitrix-intake-profile', `#!/bin/sh\nexec ${quote(process.execPath)} ${quote(profileCli)} "$@"\n`);
    // Replace npx so the real driver is exercised without network access. Every
    // downstream command must observe the selection, including the first read.
    await put(root, 'bin/npx', `#!/bin/sh
set -eu
cd ${quote(root)}
${quote(process.execPath)} -e 'const p = require("./_intake/profile.json"); if (p.version !== 1 || p.profile !== "ingest") process.exit(91)'
echo "$2" >> cli-calls
if [ "$2" = list-due ]; then echo '[{"id":"REGULATION-1","monitoring_needed":false}]'; fi
if [ "$2" = check-signal ]; then echo '{"proceed":false}'; fi
`);
    for (const name of ['npx', 'transitrix-intake-profile']) await chmod(join(bin, name), 0o755);
    const before = await snapshot(root);
    const run = () => spawnSync('bash', [join(repo, 'transitrix/skills/reg-intel/templates/reg-intel-daily.sh'), root], {
      encoding: 'utf8', env: { ...process.env, PATH: `${bin}:${process.env.PATH}` },
    });
    const first = run();
    if (conflict) {
      assert.equal(first.status, 2, first.stderr);
      assert.match(first.stderr, /profile conflict/);
      assert.deepEqual(await snapshot(root), before);
    } else {
      assert.equal(first.status, 0, first.stderr);
      assert.match(await readFile(join(root, 'cli-calls'), 'utf8'), /^list-due\n/);
      // Preserve even noncanonical formatting on an existing matching marker.
      const marker = '{ "version": 1, "profile": "ingest" }\n';
      await put(root, '_intake/profile.json', marker);
      assert.equal(run().status, 0);
      assert.equal(await readFile(join(root, '_intake/profile.json'), 'utf8'), marker);
      assert.equal(await readFile(join(root, '_intake/inbox/raw.txt'), 'utf8'), 'retained input');
    }
  });
}

test('packed preflight works without a methodology checkout or vocabulary', async t => {
  const root = await workspace(t);
  const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm';
  // Emit before packing so a failed prerequisite still leaves tool identities.
  // The sealed runner must reconcile its own pins; this is not a bypass.
  const { createHash: toolHash } = await import('node:crypto');
  const digest = bytes => toolHash('sha256').update(bytes).digest('hex');
  t.diagnostic(JSON.stringify({ prerequisite: 'node', executable: process.execPath,
    version: process.version, sha256: digest(await readFile(process.execPath)) }));
  for (const [command, args] of [[npm, ['--version']], ['git', ['--version']],
    [process.env.PYTHON || 'python3', ['--version']]]) {
    const result = spawnSync(command, args, { encoding: 'utf8' });
    t.diagnostic(JSON.stringify({ prerequisite: command, command: [command, ...args],
      actual: result.status, stdout: result.stdout, stderr: result.stderr,
      error: result.error?.message }));
    assert.equal(result.status, 0, `QUALIFICATION BLOCKER: ${command} unavailable`);
  }
  const delta = git(repo, 'diff', '--binary', 'HEAD', '--');
  assert.equal(delta.status, 0, delta.stderr);
  t.diagnostic(JSON.stringify({ head: git(repo, 'rev-parse', 'HEAD').stdout.trim(),
    tracked_delta_sha256: digest(delta.stdout),
    workspace_status: git(repo, 'status', '--porcelain=v1', '--untracked-files=all').stdout }));
  const cache = join(root, 'cache');
  const packed = spawnSync(npm, ['pack', fileURLToPath(new URL('../', import.meta.url)),
    '--pack-destination', root, '--cache', cache, '--ignore-scripts', '--json'], { encoding: 'utf8' });
  assert.equal(packed.status, 0, packed.stderr);
  const archive = join(root, JSON.parse(packed.stdout)[0].filename);
  const installed = spawnSync(npm, ['install', '--prefix', join(root, 'installed'), '--cache', cache,
    '--ignore-scripts', '--no-audit', '--no-fund', '--offline', archive], { encoding: 'utf8' });
  assert.equal(installed.status, 0, installed.stderr);
  const binary = join(root, 'installed/node_modules/@transitrix/ingest-cli/intake-profile.mjs');
  const before = await readFile(join(root, '.git/config'), 'utf8');
  for (const profile of ['ingest', 'knowledge-store']) {
    const check = spawnSync(process.execPath, [binary, 'check', root, '--profile', profile], { encoding: 'utf8' });
    assert.equal(check.status, 0, check.stderr);
  }
  const selected = spawnSync(process.execPath, [binary, 'select', root, '--profile', 'knowledge-store'], { encoding: 'utf8' });
  assert.equal(selected.status, 0, selected.stderr);
  const refused = spawnSync(process.execPath, [binary, 'select', root, '--profile', 'ingest'], { encoding: 'utf8' });
  assert.equal(refused.status, 2);
  assert.match(refused.stderr, /separate workspaces/);
  assert.equal(await readFile(join(root, '.git/config'), 'utf8'), before);
  const { createHash } = await import('node:crypto');
  const hash = bytes => createHash('sha256').update(bytes).digest('hex');
  const history = git(repo, 'rev-parse', 'v8.0.0^{commit}');
  assert.equal(history.status, 0, 'QUALIFICATION BLOCKER: v8.0.0 history unavailable');
  t.diagnostic(JSON.stringify({ head: git(repo, 'rev-parse', 'HEAD').stdout.trim(),
    historical_head: history.stdout.trim(), package: JSON.parse(packed.stdout)[0].id,
    archive_sha256: hash(await readFile(archive)) }));
  for (const revision of ['candidate', history.stdout.trim()]) {
    for (const path of ['tools/knowledge_store_lint.py', 'transitrix/skills/knowledge-store/SKILL.md',
      'packages/ingest-cli/intake-profile.mjs', 'packages/ingest-cli/src/intake-profile.mjs']) {
      const old = revision === 'candidate' ? null : spawnSync('git', ['-C', repo, 'show', `${revision}:${path}`]);
      if (old) assert.equal(old.status, 0, `QUALIFICATION BLOCKER: missing ${path}`);
      const bytes = old ? old.stdout : await readFile(join(repo, path));
      await put(root, `artifacts/${revision}/${path}`, bytes);
      t.diagnostic(JSON.stringify({ revision, path, sha256: hash(bytes) }));
    }
  }
  const store = await workspace(t);
  const legacy = '_intake/processed/interview.md';
  const card = '---\ntype: source-document\nsource: https://example.org/interview\nconfidence: assumed\n---\n';
  await put(store, legacy, card);
  await put(store, 'knowledge/fact.md', `---\ntype: insight\nsource: /${legacy}\nconfidence: observed\n---\nFact\n`);
  async function probe(label, revision, expected, diagnostic) {
    const unchanged = await snapshot(store);
    const preflight = revision === 'candidate' ? binary :
      join(root, 'artifacts', revision, 'packages/ingest-cli/intake-profile.mjs');
    const commands = [[process.execPath, preflight, 'check', store, '--profile', 'knowledge-store'],
      [process.env.PYTHON || 'python3', join(root, 'artifacts', revision, 'tools/knowledge_store_lint.py'), store]];
    for (const [index, command] of commands.entries()) {
      const result = spawnSync(command[0], command.slice(1), { cwd: store, encoding: 'utf8' });
      t.diagnostic(JSON.stringify({ label, revision, command, expected: expected[index],
        actual: result.status, stdout: result.stdout, stderr: result.stderr, error: result.error?.message }));
      assert.equal(result.status, expected[index], `${result.stdout}${result.stderr}`);
      if (index && diagnostic) assert.match(result.stdout, diagnostic);
    }
    assert.deepEqual(await snapshot(store), unchanged);
  }
  await probe('legacy', 'candidate', [0, 0], /KS-013/);
  await probe('legacy', history.stdout.trim(), [0, 0]);
  await put(store, 'sources/interview.md', card);
  await put(store, legacy, '---\ntype: source-redirect\nredirect_to: /sources/interview.md\n---\n[Source](/sources/interview.md)\n');
  await probe('moved with redirect', 'candidate', [0, 0], /KS-013/);
  await probe('moved with redirect', history.stdout.trim(), [2, 1], /KS-003/);
  await rm(join(store, legacy));
  await probe('missing redirect', 'candidate', [0, 1], /KS-007/);
  await put(store, 'knowledge/fact.md', '---\ntype: insight\nsource: /_intake/processed/missing.md\nconfidence: observed\n---\n');
  await probe('dangling citation', 'candidate', [0, 1], /KS-007/);
  await probe('dangling citation', history.stdout.trim(), [0, 0]);
  await rm(join(store, 'knowledge'), { recursive: true });
  await rm(join(store, 'sources'), { recursive: true });
  const original = Buffer.from('Original interview\r\nRetained bytes.\r\n');
  await put(store, 'sources/upload.original.md', original);
  await put(store, 'sources/upload.md', `---\ntype: source-document\nsource: /sources/upload.original.md\nsource_hash: sha256:${hash(original)}\n---\n[Original](/sources/upload.original.md)\n`);
  for (const [label, expected, diagnostic] of [
    ['retained', 0, /Errors: 0/], ['changed', 1, /KS-004/], ['missing', 1, /KS-007/],
  ]) {
    if (label === 'changed') await put(store, 'sources/upload.original.md', 'changed bytes');
    if (label === 'missing') await rm(join(store, 'sources/upload.original.md'));
    const beforeCheck = await snapshot(store);
    const commands = [[process.execPath, binary, 'check', store, '--profile', 'knowledge-store'],
      [process.env.PYTHON || 'python3', join(root, 'artifacts/candidate/tools/knowledge_store_lint.py'), store]];
    for (const [index, command] of commands.entries()) {
      const result = spawnSync(command[0], command.slice(1), { cwd: store, encoding: 'utf8' });
      t.diagnostic(JSON.stringify({ label, command, expected: index ? expected : 0, actual: result.status, stdout: result.stdout, stderr: result.stderr }));
      assert.equal(result.status, index ? expected : 0, result.stderr);
      if (index) assert.match(result.stdout, diagnostic);
    }
    assert.deepEqual(await snapshot(store), beforeCheck);
    if (label === 'retained') assert.deepEqual(await readFile(join(store, 'sources/upload.original.md')), original);
  }
});

for (const type of ['type: source-document # retained', '"type": "source-document"', "type: 'source-document'"]) {
  test(`legacy OKF scalar ${type} refuses ingest`, async t => {
    const root = await workspace(t);
    await put(root, '_intake/processed/source.md', `---\n${type}\n---\nSummary\n`);
    await assert.rejects(scaffoldIntake(root), /profile conflict/);
    assert.deepEqual(await readdir(join(root, '_intake')), ['processed']);
  });
}

test('invalid stage shape refuses before recording selection', async t => {
  const root = await workspace(t);
  await put(root, '_intake/inbox', 'not a directory');
  const before = await snapshot(root);
  await assert.rejects(scaffoldIntake(root), /not a directory/);
  assert.deepEqual(await snapshot(root), before);
});
