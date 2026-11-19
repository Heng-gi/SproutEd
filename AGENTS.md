# Prototype Instructions

AILearner uses Geist, gray surfaces, 16–18px body text and a desktop-first two-panel reader. Keep the original monochrome Orbit logo. Only the active sidebar icon takes the user's accent color. Collapsed icons show their names on hover and keyboard focus in the selected language. The top bar holds the Chinese/English switch and the single Quick Ask entry.

Run the local server yourself and open the preview in the browser available to this environment. Do not give the user server-start instructions when you can run it.

Before making substantial visual changes, use the Product Design plugin's `get-context` skill when the visual source is unclear or no longer matches the current goal. When the user gives durable prototype-specific design feedback, preferences, or decisions, record them in `AGENTS.md`.

When implementing from a selected generated mock, treat that image as the source of truth for layout, component anatomy, density, spacing, color, typography, visible content, and hierarchy.

Build app UI in `src/`. Keep `.openai/hosting.json`, `worker/index.js`, `scripts/prepare-sites-build.mjs`, and `tests/sites-worker.test.mjs` intact so the same local prototype can be handed to Sites. Before a Sites handoff, run `npm run build` and `npm run test:sites`; the build must leave `dist/client/index.html`, `dist/server/index.js`, and `dist/.openai/hosting.json`.

Render highlights in yellow at their original position in documents and messages. Show one small count at the end of each overlap with two or more choices. Two conversations citing the exact same range count as two. Clicking the number or the yellow text opens the choices with their original quotes. Open the chosen conversation on the right. Keep manual highlights available. Keep new discussions temporary until their first completed exchange. Save unsent text and citations per established conversation. Removing a linked highlight offers either keeping the conversations or moving them and their descendants to Trash.

Show the direct parent on the left and the current follow-up on the right. Sibling titles share a single header per pane. Viewing the source document temporarily replaces the left pane and offers a visible restore action. Use the expanded sidebar for the current course’s document and conversation tree. Provide exercise import and manual entry for each course. Keep manual knowledge merging out of the study flow.

Keep the course overview free of the document, knowledge, and practice count strip. Use compact controls and optional advanced filters in workspace search. Settings use clear categories and aligned controls with subtle row dividers. On desktop the expanded navigation rail can be resized. Reserve the disclosure column on every tree row, distinguish document and conversation rows, and expand only one path at a time. Keep the tree collapsed when only a document is open. When opening or restoring a conversation, expand its ancestor path, highlight the current row, and scroll it into view. Let disclosure buttons browse or collapse branches until the next conversation selection. Label the selected-text action “Start a new conversation” and keep the selection as a citation in the new conversation.

Deleting a document folder moves its documents to Uncategorized and preserves the documents and their conversations. Confirm the move before deleting a populated folder. Give knowledge rows horizontal padding and keep imported exercises editable before saving them to the course.

Keep AI connections, model definitions, and retrieval policy separate. API keys stay in page memory and outside workspace data or exports. Validate each protocol through its actual model endpoint. Indicate document-index readiness separately from saved RAG settings.
