# Prototype Instructions

AILearner uses Geist, gray surfaces and a desktop-first two-panel reader. Keep the original monochrome Orbit logo. Only the active sidebar icon takes the user's accent color. Collapsed icons show their names on hover and keyboard focus in the selected language. The top bar holds the Chinese/English switch and the single Quick Ask entry.

Use a single page title alongside the main action. Pages use the full space beside the navigation rail with equal side margins. Course and document grids adapt to their available width. At Medium, use about 20px for body text and 18px for navigation and list titles. Keep the three text size settings.

In history, allow each source group and parent conversation to fold independently. Searching includes folded descendants. In the expanded reader sidebar, keep a draggable horizontal divider between navigation and the conversation tree. Remember its height and keep each section scrollable.

Run the local server yourself and open the preview in the browser available to this environment. Do not give the user server-start instructions when you can run it.

Before making substantial visual changes, use the Product Design plugin's `get-context` skill when the visual source is unclear or no longer matches the current goal. When the user gives durable prototype-specific design feedback, preferences, or decisions, record them in `AGENTS.md`.

When implementing from a selected generated mock, treat that image as the source of truth for layout, component anatomy, density, spacing, color, typography, visible content, and hierarchy.

Build app UI in `src/`. Keep `.openai/hosting.json`, `worker/index.js`, `scripts/prepare-sites-build.mjs`, and `tests/sites-worker.test.mjs` intact so the same local prototype can be handed to Sites. Before a Sites handoff, run `npm run build` and `npm run test:sites`; the build must leave `dist/client/index.html`, `dist/server/index.js`, and `dist/.openai/hosting.json`.

Render highlights in yellow at their original position in documents and messages. Use lavender for notes and add a purple underline when a note shares a highlighted range. Show one small count at the end of each overlap with two or more choices. Two conversations citing the exact same range count as two. Clicking the number or the marked text opens the choices with their original quotes and any notes. Open the chosen conversation on the right. Offer notes in the selection menu and keep existing standalone highlights readable. Show a compact note preview on hover or keyboard focus. Keep new discussions temporary until their first completed exchange. Save unsent text, citations, and document attachments per established conversation. Local attachments belong only to their conversation. Cross-course attachments carry a readable copy without a course-document link. Removing a linked highlight offers either keeping the conversations or moving them and their descendants to Trash.

By default show the direct parent on the left and the current follow-up on the right. Put the left conversation chooser in the trailing arrow of the View document / Back to conversation control. Use conversation titles in its options. Sibling titles share a single header per pane. Viewing the source document temporarily replaces the left pane and offers a visible return action. Use the expanded sidebar for the current course’s document and conversation tree. Preserve the course subpage when switching courses from the navigation bar. Open the first new document after course upload with an empty conversation pane. Provide exercise import and manual entry for each course. Place compact editable knowledge tags below the document and conversation headers. Asking about a knowledge point starts a course conversation. Style the personal notes heading like its peers and inset the course overview resume row on both sides. Keep manual knowledge merging out of the study flow.

Keep the course overview free of the document, knowledge, and practice count strip. Use compact controls and optional advanced filters in workspace search. Settings use clear categories and aligned controls with subtle row dividers. On desktop the expanded navigation rail can be resized. Reserve the disclosure column on every tree row, distinguish document and conversation rows, and expand only one path at a time. Keep the tree collapsed when only a document is open. When opening or restoring a conversation, expand its ancestor path, highlight the current row, and scroll it into view. Let disclosure buttons browse or collapse branches until the next conversation selection. Label the selected-text action “Start a new conversation” and keep the selection as a citation in the new conversation.

Deleting a document folder moves its documents to Uncategorized and preserves the documents and their conversations. Confirm the move before deleting a populated folder. Give knowledge rows horizontal padding and keep imported exercises editable before saving them to the course.

Keep AI connections, model definitions, and retrieval policy separate. API keys stay in page memory and outside workspace data or exports. Validate each protocol through its actual model endpoint. Indicate document-index readiness separately from saved RAG settings.

Configure chat, embeddings and reranking in one form with one service and one key. Offer named choices for supported purposes and allow custom model IDs. Keep retrieval tuning in advanced settings. When AI is disconnected, show a setup action at the composer, respond to attempted sends, and retain drafts across the setup round trip. About describes AILearner. Offer Small, Medium and Large text throughout the workspace, including the reader and conversations.

In the database-backed app, register and sign in with a username. Show the current username in the sidebar and its collapsed tooltip. Open the username, password and sign-out actions from that entry. Renaming requires the current password and keeps the same workspace and active sessions.

Give new accounts one clearly labelled database course with one short handout, one example conversation and one linked concept. Recent activity begins with the user’s first visit. Preserve personal edits when retiring earlier examples.

Offer account deletion in the signed-in account menu alongside sign out. Show whose account will be deleted, require the current password and an explicit permanent-deletion action, and remove records and originals only for that account.
