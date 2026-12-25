<a href="https://mohammed-ghanim-siddiqui.github.io/gate-ledger/"><picture><source media="(prefers-color-scheme: dark)" srcset="images/header-dark.svg"><img src="images/header-light.svg" width="100%" alt="Gate ledger: nobody is lost, nobody is counted twice"></picture></a>

Attendance for a factory gate where the signal is terrible. Run a full day, make the network as bad as you like, and compare the taps with the ledger.

**[Open the live page](https://mohammed-ghanim-siddiqui.github.io/gate-ledger/)** &nbsp; [![Tests](https://github.com/MOHAMMED-GHANIM-SIDDIQUI/gate-ledger/actions/workflows/tests.yml/badge.svg)](https://github.com/MOHAMMED-GHANIM-SIDDIQUI/gate-ledger/actions/workflows/tests.yml)

<a href="https://mohammed-ghanim-siddiqui.github.io/gate-ledger/"><picture><source media="(prefers-color-scheme: dark)" srcset="images/demo-dark.gif"><img src="images/demo.gif" width="100%" alt="A simulated day at a factory gate: entries wait on the phone and reach the ledger once"></picture></a>

## The problem

A guard taps a name. The phone sends it. No answer comes back.

Was it saved? The phone cannot know. Send it again and someone may be counted twice. Do not send it and someone may be lost.

## The idea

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

The ID is made once, at the tap. After that, sending again is always safe.

## Two small files

| File | Job |
| --- | --- |
| [`src/outbox.js`](src/outbox.js) | Runs on the phone. Holds every tap until the ledger confirms it. |
| [`src/ledger.js`](src/ledger.js) | Only ever grows. Recognises a repeated ID and returns the first receipt. |

```js
const ledger = createLedger({ workers });
const outbox = createOutbox({ send: (batch) => post("/entries", batch) });

outbox.tap({ workerId: "W01", direction: "in", at: Date.now() });
await outbox.drain();   // keeps trying, waits longer each time
```

## Rules it keeps

- **Missing is not zero.** No exit shows as "still inside", never as zero hours.
- **Nothing is edited.** Corrections and forgotten taps are added, with a name and a reason.
- **Roles are checked.** A guard can record. Only HR can correct, add or read the day.
- **One bad row does not block a batch.** Every entry gets its own answer.

## Run it

You need Node 20 or later. There is nothing to install.

```bash
npm test        # 16 tests
npm run demo    # lose the network twice in the terminal
```

The tests run a full day with 40% of requests lost and 40% of answers lost. Every tap comes out as exactly one entry.

## Where it came from

The system I built for the factory records 102 workers in 11 departments and has 136 automated tests of its own. This is a fresh, smaller version.

## Limits

Everything is kept in memory here. A real one also needs storage, sign-in and a server.

## More from this series

I am the only engineer on a glass and solar manufacturer's AI and automation work. Their code is private, so I rebuilt the ideas that mattered most as small public projects, with AI coding agents and made-up data.

| Project | What it shows | Live |
| --- | --- | --- |
| [Glass cut planner](https://github.com/MOHAMMED-GHANIM-SIDDIQUI/glass-cut-planner) | Cut an order with less waste | [Open](https://mohammed-ghanim-siddiqui.github.io/glass-cut-planner/) |
| [WhatsApp sender guard](https://github.com/MOHAMMED-GHANIM-SIDDIQUI/whatsapp-sender-guard) | Never message anyone twice | [Open](https://mohammed-ghanim-siddiqui.github.io/whatsapp-sender-guard/) |
| [Order intake AI](https://github.com/MOHAMMED-GHANIM-SIDDIQUI/order-intake-ai) | Every value traced to its source | [Open](https://mohammed-ghanim-siddiqui.github.io/order-intake-ai/) |
| [Solar gap finder](https://github.com/MOHAMMED-GHANIM-SIDDIQUI/solar-gap-finder) | A missing reading is not zero | [Open](https://mohammed-ghanim-siddiqui.github.io/solar-gap-finder/) |
| [Resume evidence match](https://github.com/MOHAMMED-GHANIM-SIDDIQUI/resume-evidence-match) | Every score shows its proof | [Open](https://mohammed-ghanim-siddiqui.github.io/resume-evidence-match/) |
| [Lead audit desk](https://github.com/MOHAMMED-GHANIM-SIDDIQUI/lead-audit-desk) | 60,000 leads, checked in seconds | [Open](https://mohammed-ghanim-siddiqui.github.io/lead-audit-desk/) |
| [Safe publish](https://github.com/MOHAMMED-GHANIM-SIDDIQUI/safe-publish) | No half-finished releases | [Open](https://mohammed-ghanim-siddiqui.github.io/safe-publish/) |

[Mohammed Ghanim Siddiqui](https://github.com/MOHAMMED-GHANIM-SIDDIQUI), forward deployed AI engineer. [MIT licence](LICENSE).
