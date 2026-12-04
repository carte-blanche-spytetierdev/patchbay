# Patchbay

A small node-graph editor in React and TypeScript. Drag boxes around, wire them together, and it refuses anything that would make a loop.

Built to show how I like UI work split: the rules live in plain TypeScript with tests, and the React layer just draws them and handles the pointer.

## What it does

- Drag nodes on an SVG board (mouse, pen or touch)
- Tap a red dot, then a white dot, to wire two nodes
- Refuses wiring a node to itself, wiring the same pair twice, or closing a loop, and says why in plain words
- Numbers each node in run order (topological sort), live as you rewire
- Undo and redo, with a whole drag counted as one step
- Click a wire to remove it, rename or delete the selected node

## Run it

```
npm install
npm run dev
```

## Check it

```
npm test          # graph rules and history, 12 tests
npm run typecheck
npm run build
```

## Layout

- `src/graph.ts` is the whole model: nodes, wires, the connect rules, topological order, and undo history. No React in it.
- `src/graph.test.ts` pins every rule down: what gets refused, what cascades on delete, and how drags collapse into one undo step.
- `src/App.tsx` is the board: SVG rendering, pointer capture for dragging, the two-tap wiring flow, keyboard shortcuts.

MIT licensed.
