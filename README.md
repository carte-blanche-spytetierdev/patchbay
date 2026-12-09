# Patchbay

[![CI](https://github.com/carte-blanche-spytetierdev/patchbay/actions/workflows/ci.yml/badge.svg)](https://github.com/carte-blanche-spytetierdev/patchbay/actions/workflows/ci.yml)

Drag boxes, wire them together, and it won't let you build a loop. That's the whole app.

I made it to show how I split UI work. Every rule lives in `src/graph.ts` as plain TypeScript: what can connect to what, what happens to the wires when a node goes, what counts as one undo step. `src/graph.test.ts` pins those down. `src/App.tsx` only draws the result and handles the pointer, so the rules get checked without a browser in the loop.

A few things that took more than one pass:

- A drag fires dozens of move events. Undo should take back the whole drag, not the last pixel, so moves during a drag merge into one history step.
- The board frames itself around the nodes so it fits a phone or a wide monitor, but it holds still while you drag. Otherwise the view slides out from under your finger.
- Wires are 2px wide. Thumbs aren't. Every wire and port has an invisible fat hit area.

`npm install`, then `npm run dev`. `npm test` runs the rule checks.

MIT.
