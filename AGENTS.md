# Prototype Instructions

User preferences: reference HKUDS/DeepTutor source for Geist typography, generous spacing, quiet navigation and gray surfaces. Keep black/white/gray accents, comfortable 16–18px body text, desktop-first two-panel reader. Approved generated screens represent default reading and nested parent/child states of the same app. UI language is English per supplied PRD.

Run the local server yourself and open the preview in the browser available to this environment. Do not give the user server-start instructions when you can run it.

Before making substantial visual changes, use the Product Design plugin's `get-context` skill when the visual source is unclear or no longer matches the current goal. When the user gives durable prototype-specific design feedback, preferences, or decisions, record them in `AGENTS.md`.

When implementing from a selected generated mock, treat that image as the source of truth for layout, component anatomy, density, spacing, color, typography, visible content, and hierarchy.

Build app UI in `src/`. Keep `.openai/hosting.json`, `worker/index.js`, `scripts/prepare-sites-build.mjs`, and `tests/sites-worker.test.mjs` intact so the same local prototype can be handed to Sites. Before a Sites handoff, run `npm run build` and `npm run test:sites`; the build must leave `dist/client/index.html`, `dist/server/index.js`, and `dist/.openai/hosting.json`.

Highlights must render directly over the selected text at its original document position, never as appended quotations at the bottom. Preserve document layout and text content.
