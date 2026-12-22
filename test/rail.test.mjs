import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { Rail, GateError } from '../src/rail.mjs';

const definition = JSON.parse(readFileSync(new URL('../examples/rail.json', import.meta.url), 'utf8'));
const fresh = () => new Rail().define(definition);

test('a stage will not close without its evidence', () => {
  const rail = fresh();
  rail.addEvidence('brief', 'goal', 'Let shop owners export orders to CSV');
  assert.throws(() => rail.close('brief'), (e) => e instanceof GateError && /acceptance criteria, constraints/.test(e.message));
  rail.addEvidence('brief', 'acceptance criteria', 'docs/brief.md#acceptance');
  rail.addEvidence('brief', 'constraints', 'No new dependencies; must run on the existing VPS');
  rail.close('brief');
  assert.equal(rail.current().name, 'plan');
});

test('stages close in order', () => {
  const rail = fresh();
  for (const need of definition.rail[1].needs) rail.addEvidence('plan', need, `docs/plan.md#${need}`);
  assert.throws(() => rail.close('plan'), /close "brief" before "plan"/);
});

test('evidence must be a kind the stage takes, with a reference', () => {
  const rail = fresh();
  assert.throws(() => rail.addEvidence('brief', 'screenshots per case', 'x.png'), /does not take/);
  assert.throws(() => rail.addEvidence('brief', 'goal', '   '), /needs a reference/);
  assert.throws(() => rail.addEvidence('nope', 'goal', 'x'), /unknown stage/);
});

test('reopening a stage reopens everything after it', () => {
  const rail = fresh();
  for (const stage of ['brief', 'plan']) {
    for (const need of rail.stage(stage).needs) rail.addEvidence(stage, need, `evidence for ${need}`);
    rail.close(stage);
  }
  rail.reopen('brief', 'client changed the goal');
  assert.deepEqual(rail.stages().slice(0, 2).map((s) => s.status), ['open', 'open']);
  assert.equal(rail.current().name, 'brief');
});

test('state survives a restart and defining again keeps it', () => {
  const file = join(mkdtempSync(join(tmpdir(), 'ethan-')), 'rail.db');
  const first = new Rail(file).define(definition);
  first.addEvidence('brief', 'goal', 'Ship CSV export');
  const second = new Rail(file).define(definition);
  assert.deepEqual(second.missing('brief'), ['acceptance criteria', 'constraints']);
});

test('report gives the admin panel progress and what is missing', () => {
  const rail = fresh();
  for (const need of rail.stage('brief').needs) rail.addEvidence('brief', need, 'ok');
  rail.close('brief');
  const r = rail.report('shop-api');
  assert.equal(r.progress, '1/5');
  assert.equal(r.current, 'plan');
  assert.deepEqual(r.stages[1].missing, ['work breakdown', 'risks', 'test plan']);
});

test('the CLI refuses an early close with exit code 2', () => {
  const dir = mkdtempSync(join(tmpdir(), 'ethan-cli-'));
  const cli = fileURLToPath(new URL('../bin/ethan.mjs', import.meta.url));
  const run = (...args) => execFileSync(process.execPath, ['--no-warnings', cli, ...args], { cwd: dir, encoding: 'utf8' });
  run('init');
  run('add', 'brief', 'goal', 'Ship', 'CSV', 'export');
  assert.throws(() => run('close', 'brief'), (e) => e.status === 2 && /cannot close without/.test(e.stderr));
  assert.match(run('status'), /missing: acceptance criteria, constraints/);
});
