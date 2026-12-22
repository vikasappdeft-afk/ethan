#!/usr/bin/env node
// ethan: keep a repository on the rail from the command line.
//
//   ethan init [rail.json]               start a rail in .ethan/rail.db (kept if it exists)
//   ethan status                         where the work stands and what is missing
//   ethan add <stage> <kind> <ref...>    record evidence (a file, link, run id or note)
//   ethan close <stage>                  close a stage; refused until its evidence is in
//   ethan reopen <stage> <reason...>     reopen a stage and everything after it
//   ethan report [--post URL]            print the admin-panel snapshot, or send it

import { mkdirSync, readFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { Rail, GateError } from '../src/rail.mjs';

const DIR = process.env.ETHAN_DIR ?? '.ethan';
const DEFAULT_RAIL = new URL('../examples/rail.json', import.meta.url);

function open() {
  mkdirSync(DIR, { recursive: true });
  return new Rail(join(DIR, 'rail.db'));
}

function printStatus(rail) {
  for (const s of rail.stages()) {
    const mark = s.status === 'closed' ? '✓' : rail.current()?.name === s.name ? '▶' : '·';
    const missing = s.status === 'open' ? rail.missing(s.name) : [];
    console.log(`${mark} ${s.name.padEnd(10)} ${s.status === 'closed' ? `closed ${s.closed_at}` : missing.length ? `missing: ${missing.join(', ')}` : 'ready to close'}`);
  }
}

async function main([cmd, ...args]) {
  const rail = open();
  switch (cmd) {
    case 'init': {
      rail.define(JSON.parse(readFileSync(args[0] ?? DEFAULT_RAIL, 'utf8')));
      printStatus(rail);
      break;
    }
    case 'status':
      printStatus(rail);
      break;
    case 'add': {
      const [stage, kind, ...ref] = args;
      rail.addEvidence(stage, kind, ref.join(' '));
      console.log(`recorded ${kind} for ${stage}; still missing: ${rail.missing(stage).join(', ') || 'nothing'}`);
      break;
    }
    case 'close':
      rail.close(args[0]);
      console.log(`closed ${args[0]}; now at ${rail.current()?.name ?? 'the end of the rail'}`);
      break;
    case 'reopen':
      rail.reopen(args[0], args.slice(1).join(' ') || 'no reason given');
      printStatus(rail);
      break;
    case 'report': {
      const snapshot = rail.report(process.env.ETHAN_REPO ?? basename(process.cwd()));
      const i = args.indexOf('--post');
      if (i === -1) {
        console.log(JSON.stringify(snapshot, null, 2));
        break;
      }
      const res = await fetch(args[i + 1], {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${process.env.ETHAN_PANEL_TOKEN ?? ''}` },
        body: JSON.stringify(snapshot),
      });
      if (!res.ok) throw new Error(`admin panel answered ${res.status}`);
      console.log(`reported ${snapshot.progress} to the admin panel`);
      break;
    }
    default:
      console.log(readFileSync(new URL(import.meta.url), 'utf8').split('\n').slice(1, 10).map((l) => l.replace(/^\/\/ ?/, '')).join('\n'));
  }
}

main(process.argv.slice(2)).catch((err) => {
  console.error(err instanceof GateError ? `gate: ${err.message}` : err.message);
  process.exit(err instanceof GateError ? 2 : 1);
});
