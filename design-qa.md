# Design QA — Personal Learning Assistant

final result: passed

## Visual target and implementation

- Approved visual direction: generated image `C:/Users/wmh/.codex/generated_images/01a1e9d2-9c08-79e3-a1d8-9b7e4eaa00b6/exec-30d06abc-529e-486c-8a54-d181e430552b.png` (default reading) and `exec-2cfa4600-0741-471f-8ed1-6bf9c4335d62.png` (parent/child state).
- Later user instruction: prioritize open-source DeepTutor typography, spacing, and interface style. This is a direction-based implementation, not a pixel-for-pixel clone of generated text.
- Source reference: DeepTutor `web/app/layout.tsx`, `web/app/globals.css`, `web/package.json` read directly from the HKUDS repository.
- Browser-rendered implementation: `qa/workspace-desktop.jpg`, `qa/branch-desktop.jpg`, `qa/workspace-mobile.jpg`, `qa/chat-mobile.jpg`, `qa/settings-dark.jpg`.
- Full-view combined comparison: `qa/comparison.jpg`. Focused conversation region: `qa/comparison-detail.jpg`. Both were opened and inspected.
- Desktop CSS viewport / implementation image: 1440 × 1024, density 1. Source 1488 × 1056 normalized to 1440 × 1024 for side-by-side inspection. Both are flat app-only frames.
- Mobile: 390 × 844, density 1. Reading and conversation are separate tabs on mobile.
- State: light mode, MPI document page 32, top-level conversation; branch screenshot uses existing Uneven message sizes child. Dark mode independently inspected in Settings.

## Findings and iteration history

1. [P2, fixed] Main scroll position persisted across navigation, causing a heading to appear above the visible viewport after route changes. Added a route-dependent scroll reset on the main region. Post-fix mobile reader capture confirms header and content are visible. This was an implementation defect, not source drift.
2. [P2, fixed] Standalone export initially embedded literal control characters from a dependency in an inline script; Vite's HTML parser rejected it. Changed standalone packaging to an embedded base64 JavaScript module. Reloaded `preview.html` and observed the complete course home instead of an error screen.
3. No remaining actionable P0/P1/P2 visual findings in inspected states.

## Required fidelity surfaces

- **Typography:** Geist 400/500/600 bundled locally, matching DeepTutor's UI family. Main chat body 17px/1.85; document body approximately 16px/1.9; page titles 34–39px. Generated mocks had oversized bold text; the lighter weights and practical reading scale implement the subsequent DeepTutor instruction. Auxiliary labels remain smaller; they are secondary to reading content.
- **Layout and spacing:** collapsed 72px rail; desktop 50/50 panels, adjustable by pointer or arrow keys; source and conversation scroll independently. Comfortable 24–48px main gutters and 44px section separation. The actual source is a readable paper surface with a table/code sample, consistent with the approved reading direction. Mobile uses a 58px rail and one active panel. Measured document width equals viewport width (390px), without document-level horizontal overflow.
- **Colors:** white canvas, #f7f7f7 surfaces, #e5e5e5 borders, near-black primary controls. Dark theme uses separate foreground/background/line tokens. User's monochrome preference overrides DeepTutor's blue/terracotta accents.
- **Assets:** no raster artwork is required by these content-first screens. Geist is bundled, Lucide icons match the library used by DeepTutor; no ChatGPT/DeepTutor brand logos copied. Icons remain vector-sharp. No stand-in decorative imagery.
- **Copy:** course-centered navigation and English UI follow the PRD. Source name/page, user question, explanatory answer, highlights, branch action and composer appear in the reading view. Prepared AI output and missing backend services are identified. The generated mock's sample educational prose is shortened rather than copied verbatim.

## Browser interactions tested

- Course home -> document -> source link replaces left document at page 18 and preserves right conversation.
- Explore a branch -> independent child; quote is prepared without automatic send; sending updates title and returns prepared response.
- Open conversation history and restore an existing child, showing parent on the left and sibling tabs on the right.
- Complete all three example practice questions; correct answer, incorrect answer, written feedback, and persisted 50% objective score.
- Merge knowledge points and undo, restoring the concept list.
- Switch Light/Dark themes; visually inspect contrast and selected controls.
- Create a test course, observe its empty overview, move it to Trash, observe restore control.
- Mobile source/conversation switching; measured viewport and document width.
- Load the final standalone `preview.html` and observe course home.
- Browser application console inspection before standalone packaging: no errors or warnings. The export parser failure was subsequently fixed and reloaded successfully.
- Production build passed after functional fixes. Standalone uses the same compiled bundle and embedded font assets.

## Follow-up polish and explicit limits

- P3: add more content-specific document examples and richer loading states after real services exist.
- PPT rendering, actual PDF annotation coordinates, RAG, AI, remote question search, automatic knowledge extraction, multi-user authentication and automatic Trash expiry are integration work, not completed backend features. See README.
- The supplied long PRD was truncated by conversation retrieval; unread latter sections are not claimed to be exhaustively validated.

## Inline highlight regression fix

- Replaced the appended-highlight paragraph list with React text-node annotation at the source ranges. Removed the permanently hardcoded example mark.
- Save offsets plus surrounding quote context; old text-only annotations resolve back into existing source text. Conversation selections do not become document paragraphs.
- Browser checked cross-element and table-cell selections: document textContent before/after is identical. Reload restored the marks at their source locations.
- Anchor checks passed for repeated quotes, legacy records, changed offsets, missing quotes and overlapping annotations.
- Highlight padding is zero to preserve the source line wrapping.
- Evidence: qa/inline-highlights.jpg.
- final result: passed
