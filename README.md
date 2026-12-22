<div align="center">

# Ethan

### Drive a repository from brief to handover on a gated, evidence-based rail

<img src="https://img.shields.io/badge/Developer%20tooling-455A64?style=for-the-badge" alt="Developer tooling"> <img src="https://img.shields.io/badge/Node.js-339933?style=for-the-badge&logo=nodedotjs&logoColor=white" alt="Node.js"> <img src="https://img.shields.io/badge/SQLite-003B57?style=for-the-badge&logo=sqlite&logoColor=white" alt="SQLite"> <img src="https://img.shields.io/badge/Claude%20Code-D97757?style=for-the-badge&logo=anthropic&logoColor=white" alt="Claude Code">

<sub>Dev tooling · npm kit</sub>

</div>

---

## Overview

Ethan puts an AI-driven project on rails. The work moves from the brief to handover through fixed stages, and each stage closes only when it has evidence: test results, screenshots, a recorded decision. Progress is reported to an admin panel, so anyone can see where a repository stands without asking.

It is used for long QA and delivery runs, including multi-day test passes with saved memory between sessions.

## The rail

```mermaid
flowchart LR
  B["📄 Brief"] --> P["🗺️ Plan"]
  P --> BU["🔨 Build"]
  BU --> V["🧪 Verify"]
  V --> H["📦 Handover"]
  P -.evidence.-> E[("Evidence store")]
  BU -.evidence.-> E
  V -.evidence.-> E
  E --> A["📊 Admin panel"]
```

## Highlights

- 🚦 **Gates, not good intentions:** a stage cannot close without the evidence it requires.
- 🗂️ **Everything recorded:** decisions, test results and screenshots are stored with the stage that produced them.
- 📊 **Admin panel:** progress across repositories in one place.
- 🔁 **Resumable:** saved state lets long runs continue across sessions.

## Samples

Selected modules and examples. Click to expand.

<details>
<summary><b>examples/rail.json</b> · Rail definition with the evidence each stage needs</summary>

```json
{
  "rail": [
    { "stage": "brief",    "needs": ["goal", "acceptance criteria", "constraints"] },
    { "stage": "plan",     "needs": ["work breakdown", "risks", "test plan"] },
    { "stage": "build",    "needs": ["changes linked to tasks", "review verdict"] },
    { "stage": "verify",   "needs": ["test results", "screenshots per case", "open issues"] },
    { "stage": "handover", "needs": ["release notes", "known limits", "sign-off"] }
  ],
  "report_to": "admin-panel"
}
```

</details>

## Run it

Node.js 22.5+ (uses the built-in `node:sqlite`), no dependencies.

```bash
node bin/ethan.mjs init examples/rail.json
node bin/ethan.mjs add brief goal "Let shop owners export orders to CSV"
node bin/ethan.mjs close brief          # refused until all of the stage's evidence is in
node bin/ethan.mjs report --post https://panel.example.com/api/rails
npm test
```

| Path | What it is |
|---|---|
| [`src/rail.mjs`](src/rail.mjs) | Stages, evidence, gates and reopening, stored in SQLite |
| [`bin/ethan.mjs`](bin/ethan.mjs) | The command line |
| [`test/rail.test.mjs`](test/rail.test.mjs) | Tests, including resuming after a restart |

---

<div align="center">

<sub>This repository holds the core design, documentation and selected modules. The full system runs in a private repository.</sub><br>
<sub>Built by <a href="https://github.com/vikasappdeft-afk">Vikas Kumawat</a> · AI Innovation and Engineering Lead</sub>

</div>
