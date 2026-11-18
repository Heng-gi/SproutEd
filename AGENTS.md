# Prototype Instructions

AILearner uses Geist, gray surfaces, 16–18px body text and a desktop-first two-panel reader. Keep the original monochrome Orbit logo. Only the active sidebar icon takes the user's accent color. Collapsed icons show their names on hover and keyboard focus in the selected language. The top bar holds the Chinese/English switch and the single Quick Ask entry.

Run the local server yourself and open the preview in the browser available to this environment. Do not give the user server-start instructions when you can run it.

Before making substantial visual changes, use the Product Design plugin's `get-context` skill when the visual source is unclear or no longer matches the current goal. When the user gives durable prototype-specific design feedback, preferences, or decisions, record them in `AGENTS.md`.

When implementing from a selected generated mock, treat that image as the source of truth for layout, component anatomy, density, spacing, color, typography, visible content, and hierarchy.

Build app UI in `src/`. Keep `.openai/hosting.json`, `worker/index.js`, `scripts/prepare-sites-build.mjs`, and `tests/sites-worker.test.mjs` intact so the same local prototype can be handed to Sites. Before a Sites handoff, run `npm run build` and `npm run test:sites`; the build must leave `dist/client/index.html`, `dist/server/index.js`, and `dist/.openai/hosting.json`.

Render highlights in yellow at their original position in documents and messages. Show one small count at the end of each overlap with two or more choices. Two conversations citing the exact same range count as two. Clicking the number or the yellow text opens the choices with their original quotes. Open the chosen conversation on the right. Keep manual highlights available. Save a new follow-up upon its first send. Removing a linked highlight offers either keeping the conversations or moving them and their descendants to Trash.
