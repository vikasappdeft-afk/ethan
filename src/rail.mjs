// The rail: fixed stages from brief to handover. A stage closes only when its evidence is in.
// State lives in SQLite so a long run can stop and pick up where it left off.

import { DatabaseSync } from 'node:sqlite';

const SCHEMA = `
  CREATE TABLE IF NOT EXISTS stages (
    position INTEGER PRIMARY KEY,
    name     TEXT UNIQUE NOT NULL,
    needs    TEXT NOT NULL,            -- JSON array of evidence kinds this stage requires
    status   TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'closed')),
    closed_at TEXT
  );
  CREATE TABLE IF NOT EXISTS evidence (
    id       INTEGER PRIMARY KEY AUTOINCREMENT,
    stage    TEXT NOT NULL REFERENCES stages(name),
    kind     TEXT NOT NULL,
    ref      TEXT NOT NULL,            -- a file path, URL, test-run id or short note
    added_at TEXT NOT NULL DEFAULT (datetime('now'))
  );
  CREATE TABLE IF NOT EXISTS events (
    id    INTEGER PRIMARY KEY AUTOINCREMENT,
    at    TEXT NOT NULL DEFAULT (datetime('now')),
    stage TEXT,
    what  TEXT NOT NULL
  );
`;

export class GateError extends Error {}

export class Rail {
  constructor(file = ':memory:') {
    this.db = new DatabaseSync(file);
    this.db.exec('PRAGMA foreign_keys = ON;');
    this.db.exec(SCHEMA);
  }

  /** Load a rail definition ({ rail: [{ stage, needs }] }). Safe to call again: existing state is kept. */
  define(definition) {
    const insert = this.db.prepare('INSERT OR IGNORE INTO stages (position, name, needs) VALUES (?, ?, ?)');
    definition.rail.forEach(({ stage, needs }, i) => insert.run(i, stage, JSON.stringify(needs)));
    return this;
  }

  stages() {
    return this.db.prepare('SELECT position, name, needs, status, closed_at FROM stages ORDER BY position').all()
      .map((s) => ({ ...s, needs: JSON.parse(s.needs) }));
  }

  stage(name) {
    const s = this.stages().find((x) => x.name === name);
    if (!s) throw new GateError(`unknown stage "${name}"`);
    return s;
  }

  /** The first stage that is still open: where the work is now. */
  current() {
    return this.stages().find((s) => s.status === 'open') ?? null;
  }

  addEvidence(stageName, kind, ref) {
    const s = this.stage(stageName);
    if (s.status === 'closed') throw new GateError(`"${stageName}" is closed; reopen it before changing its evidence`);
    if (!s.needs.includes(kind)) throw new GateError(`"${stageName}" does not take "${kind}" (it needs: ${s.needs.join(', ')})`);
    if (!String(ref ?? '').trim()) throw new GateError('evidence needs a reference: a file, link, run id or note');
    this.db.prepare('INSERT INTO evidence (stage, kind, ref) VALUES (?, ?, ?)').run(stageName, kind, String(ref).trim());
    this.log(stageName, `evidence: ${kind}`);
  }

  evidence(stageName) {
    return this.db.prepare('SELECT kind, ref, added_at FROM evidence WHERE stage = ? ORDER BY id').all(stageName);
  }

  missing(stageName) {
    const have = new Set(this.evidence(stageName).map((e) => e.kind));
    return this.stage(stageName).needs.filter((n) => !have.has(n));
  }

  /** Close a stage. Refuses if an earlier stage is open or any required evidence is missing. */
  close(stageName) {
    const s = this.stage(stageName);
    const earlier = this.stages().find((x) => x.position < s.position && x.status === 'open');
    if (earlier) throw new GateError(`close "${earlier.name}" before "${stageName}"`);
    const missing = this.missing(stageName);
    if (missing.length) throw new GateError(`"${stageName}" cannot close without: ${missing.join(', ')}`);
    this.db.prepare("UPDATE stages SET status = 'closed', closed_at = datetime('now') WHERE name = ?").run(stageName);
    this.log(stageName, 'closed');
  }

  /** Reopen a stage and every stage after it: later work rested on it. */
  reopen(stageName, reason) {
    const s = this.stage(stageName);
    this.db.prepare("UPDATE stages SET status = 'open', closed_at = NULL WHERE position >= ?").run(s.position);
    this.log(stageName, `reopened: ${reason}`);
  }

  log(stage, what) {
    this.db.prepare('INSERT INTO events (stage, what) VALUES (?, ?)').run(stage, what);
  }

  /** The snapshot the admin panel shows. */
  report(repo) {
    const stages = this.stages().map((s) => ({
      stage: s.name, status: s.status, closed_at: s.closed_at,
      evidence: this.evidence(s.name).length, missing: s.status === 'open' ? this.missing(s.name) : [],
    }));
    const closed = stages.filter((s) => s.status === 'closed').length;
    return { repo, current: this.current()?.name ?? 'done', progress: `${closed}/${stages.length}`, stages };
  }
}
