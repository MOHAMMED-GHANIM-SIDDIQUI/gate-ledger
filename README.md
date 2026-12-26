<a href="https://mohammed-ghanim-siddiqui.github.io/gate-ledger/"><picture><source media="(prefers-color-scheme: dark)" srcset="images/header-dark.svg"><img src="images/header-light.svg" width="100%" alt="Gate Ledger. Attendance tracking that works offline and syncs later."></picture></a>

Attendance tracking for a factory gate with a weak network connection. Entries are saved on the phone first and uploaded in the background, without creating duplicates.

This is a smaller public version of the attendance app I built for Birkan Engineering. A [recording of the actual app](https://mohammed-ghanim-siddiqui.github.io/#gate) with sample workers is on my portfolio.

**[Live demo](https://mohammed-ghanim-siddiqui.github.io/gate-ledger/)** &nbsp; [![Tests](https://github.com/MOHAMMED-GHANIM-SIDDIQUI/gate-ledger/actions/workflows/tests.yml/badge.svg)](https://github.com/MOHAMMED-GHANIM-SIDDIQUI/gate-ledger/actions/workflows/tests.yml)

<a href="https://mohammed-ghanim-siddiqui.github.io/gate-ledger/"><picture><source media="(prefers-color-scheme: dark)" srcset="images/demo-dark.gif"><img src="images/demo.gif" width="100%" alt="A simulated day at a factory gate. Entries wait on the phone and are saved to the ledger once"></picture></a>

## Background

A guard taps a worker's name and the phone sends the entry, but no response comes back. The entry may or may not have been saved. Sending it again could count the worker twice, and not sending it could lose the entry.

## How it works

```mermaid
sequenceDiagram
    participant G as Guard
    participant P as Phone (outbox)
    participant L as Ledger
    G->>P: Taps "Asha"
    Note over P: Makes request ID r1 and keeps the entry
    P->>L: r1, Asha, in, 08:30
    L--xP: Saved, but the answer is lost
    P->>L: r1, Asha, in, 08:30
    L->>P: Already saved as entry 41
    Note over P: Clears the entry
```

The request ID is created once, when the guard taps the name. If the same ID is received again, the ledger returns the original receipt and does not add a new entry.

## Files

| File | Purpose |
| --- | --- |
| [`src/outbox.js`](src/outbox.js) | Runs on the phone and keeps each entry until the ledger confirms it |
| [`src/ledger.js`](src/ledger.js) | Append-only record that recognises repeated request IDs |

```js
const ledger = createLedger({ workers });
const outbox = createOutbox({ send: (batch) => post("/entries", batch) });

outbox.tap({ workerId: "W01", direction: "in", at: Date.now() });
await outbox.drain();   // keeps trying, waits longer each time
```

## Rules

- **Missing exits.** A worker with no exit is shown as "still inside" and not as zero hours.
- **Corrections.** Records are not edited. Corrections and missed taps are added as new records with a name and a reason.
- **Permissions.** Guards can record entries. Only HR can correct, add or view the day.
- **Batches.** Each entry in a batch gets its own result, so one invalid entry does not block the others.

## Running it

Requires Node 20 or later. There are no packages to install.

```bash
npm test        # 16 tests
npm run demo    # lose the network twice in the terminal
```

The tests simulate a full day with 40% of requests and 40% of responses lost, and confirm that each tap results in exactly one entry.

## Related work

The attendance app I built for Birkan covers 102 workers in 11 departments and has 136 automated tests. This repository is a smaller, separate version.

## Limitations

Data is kept in memory. Production use would also need storage, sign-in and a server.

## Other projects

I am the only engineer on the Birkan Engineering project, for a glass and solar manufacturer. The company's code is private, so I have rebuilt some of the main ideas as small public projects with sample data. They were developed with AI coding agents.

| Project | Description | Demo |
| --- | --- | --- |
| [Glass Cut Planner](https://github.com/MOHAMMED-GHANIM-SIDDIQUI/glass-cut-planner) | Cutting plans for glass orders | [Open](https://mohammed-ghanim-siddiqui.github.io/glass-cut-planner/) |
| [WhatsApp Sender Guard](https://github.com/MOHAMMED-GHANIM-SIDDIQUI/whatsapp-sender-guard) | Prevents duplicate messages | [Open](https://mohammed-ghanim-siddiqui.github.io/whatsapp-sender-guard/) |
| [Order Intake AI](https://github.com/MOHAMMED-GHANIM-SIDDIQUI/order-intake-ai) | Order extraction with source checking | [Open](https://mohammed-ghanim-siddiqui.github.io/order-intake-ai/) |
| [Solar Gap Finder](https://github.com/MOHAMMED-GHANIM-SIDDIQUI/solar-gap-finder) | Separates plant faults from missing readings | [Open](https://mohammed-ghanim-siddiqui.github.io/solar-gap-finder/) |
| [Resume Evidence Match](https://github.com/MOHAMMED-GHANIM-SIDDIQUI/resume-evidence-match) | Resume matching with evidence | [Open](https://mohammed-ghanim-siddiqui.github.io/resume-evidence-match/) |
| [Lead Audit Desk](https://github.com/MOHAMMED-GHANIM-SIDDIQUI/lead-audit-desk) | Follow-up audit for sales leads | [Open](https://mohammed-ghanim-siddiqui.github.io/lead-audit-desk/) |
| [Safe Publish](https://github.com/MOHAMMED-GHANIM-SIDDIQUI/safe-publish) | Website publishing with rollback | [Open](https://mohammed-ghanim-siddiqui.github.io/safe-publish/) |

[Mohammed Ghanim Siddiqui](https://github.com/MOHAMMED-GHANIM-SIDDIQUI) | [Portfolio](https://mohammed-ghanim-siddiqui.github.io/) | [MIT licence](LICENSE)
