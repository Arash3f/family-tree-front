# Design: MCP human responses, birthday month export, MCP landing + guide

Date: 2026-11-28  
Status: draft for user review  
Branch context: work builds on `origin/mcp` (MCP tools + OAuth already exist there)

## Goal

Three related product improvements for Family Tree:

1. Make ChatGPT/MCP answers clean and accurate for end users (no raw person UUIDs in user-facing text; fewer wrong/hallucinated facts).
2. Add a birthday-calendar export: one PNG of the current month view plus the month’s birthday list with avatars.
3. Introduce MCP on the marketing homepage (short section) and ship a full FA/EN guide article under `/guides`.

## Decisions already agreed

| Topic | Choice |
|-------|--------|
| MCP pain | Both noise (IDs) and accuracy; clean output first, then accuracy |
| ID strategy | UUIDs stay for the model (`refs`); user-facing text is names/relations only |
| Approach | Presenter layer + stronger instructions (Approach 1) |
| Birthday PNG | Month calendar grid + list with small avatars |
| Homepage | Short landing section + full `/guides` article |

---

## 1. MCP — human-facing presenter + accuracy

### Problem

`app/presentation/mcp/tools.py` returns full REST DTO dumps via `_dump(...)`. Models then echo UUIDs, role ids, photo URLs, and path id lists to users. Relationship tools expose `path_person_ids` without names, which pushes the model to invent or mangle kinship text.

### Architecture

Keep existing tools and auth. Add a thin presentation layer used only by MCP:

```
use case / DTO  →  mcp/presenters.py  →  { summary, data, refs }  →  JSON-RPC tool result
```

Do **not** change REST or GraphQL response shapes.

### Response envelope (every successful tool)

```json
{
  "summary": "Human-readable paragraph(s); language rules in i18n note.",
  "data": {},
  "refs": {}
}
```

- `summary`: what the model should paraphrase for the user. No UUIDs.
- `data`: structured facts useful for follow-up reasoning (names, dates, labels). No raw photo URLs; no pagination internals beyond `page` / `total` on search.
- `refs`: opaque ids for the *next* tool call only (`tree_id`, `person_id`, `from_person_id`, `to_person_id`, …).

Errors stay as today (`error`, `code`, `status_code`, `detail`) but `detail` should stay user-safe (already AppException text).

### Per-tool shaping

| Tool | `summary` | `data` (keep) | `refs` | Drop from payload |
|------|-----------|---------------|--------|-------------------|
| `whoami` | “You are {fullname} (@{username}), {account_type}.” | username, fullname, account_type | omit | email, id, role_id |
| `list_trees` | Count + tree titles | `[{ title, person_count? }]` | `[{ tree_id, title }]` mapped by title | Internal timestamps noise if unused |
| `search_persons` | “N matches for ‘…’” or “no matches”; if N>1 say choose one | `[{ name, birth_date?, gender? }]` | `[{ person_id, name }]` | Full DTO dump, photo urls, parent ids |
| `get_person` | One-line bio | name, gender, birth/death, place fields that exist | tree_id, person_id | Raw media URLs |
| `get_person_card` | Name + parents/spouses/children as names | nested name lists | person_id + related person_ids keyed by role | UUID-only child lists without names |
| `get_relationship` | Label + named path e.g. `علی ← پدر ← حسین` | `label_fa` / `label_en`, `path_names[]` | tree_id, from/to person_id | Bare `path_person_ids` as the only path |

### Accuracy rules

1. **Named kinship path:** When resolving `get_relationship`, load person display names for each id in the path and put them in `summary` / `data.path_names`. Prefer existing label fields (`label_fa` / `label_en`).
2. **No invention:** Strengthen `INSTRUCTIONS` in `protocol.py`:
   - Use only tool results; never invent people or dates.
   - Never show `refs` or any UUID to the user.
   - Prefer `list_trees` → `search_persons` → detail tools.
   - On multiple name matches, ask which person (using names from `data`) before calling id-scoped tools.
3. **Tool descriptions:** Rewrite `TOOL_DEFS` descriptions to say “returns summary for the user; refs are for subsequent calls only.”
4. **Homonyms:** `search_persons` must not pick a single match silently when several share a name; list them.

### i18n note

- Put both `label_fa` and `label_en` in `data` whenever the API has them.
- `summary` language: use the authenticated user’s stored UI locale preference when present; otherwise write `summary` in English and still include the Persian kinship label in parentheses when relevant (ChatGPT UI is often EN).

### Files (backend, on `mcp` branch)

- `app/presentation/mcp/presenters.py` (new)
- `app/presentation/mcp/tools.py` (wire presenters)
- `app/presentation/mcp/protocol.py` (`INSTRUCTIONS`, tool descriptions)
- `docs/MCP.md` (document envelope)
- `tests/unit/mcp/` — presenter + protocol tests for “no UUID in summary”, named path, multi-match search shape

### Out of scope

- New high-level tools (“birthdays this month”, write tools)
- Replacing the minimal JSON-RPC stack with a full MCP SDK
- Changing public REST/GraphQL contracts

### Testing

- Unit: each presenter strips UUIDs from `summary`; `refs` still contains required ids.
- Unit: relationship presenter builds `path_names` in order.
- Existing MCP protocol tests updated for new JSON shape.

---

## 2. Birthday calendar — month PNG export

### Problem

`BirthdayCalendar.tsx` shows a month grid and a list but has no download.

### UX

- In the calendar panel header (when `canViewBirthDate`), add an **Export** control next to close.
- Disabled/empty hint when the visible month has zero birthdays (still allow export of empty month if useful — **recommendation:** allow export always so the month grid is shareable; list section shows empty copy).
- Filename: `birthdays-{year}-{month}.png` (locale-aware digits not required in filename; ASCII).

### Visual composition (one image)

Top to bottom in an off-screen (or visually hidden export root) layout:

1. Title: birthday calendar + month/year title (same calendar as UI: Jalali for `fa`, Gregorian otherwise)
2. Weekday row + month day grid (mark days with birthdays; avatars on cells as in UI where practical)
3. Heading “This month” / equivalent
4. Full list of people with birthday in that month: avatar + display name + month/day

No spotlight strip in the export (keeps the image about the whole month).

### Technical approach

Reuse existing `captureElementPng` + `downloadBlob` from `src/lib/pedigree/export-image.ts` / `download.ts` via **dynamic import** (same pattern as poster export — do not statically pull `html-to-image` into the tree chrome bundle).

Implementation sketch:

- `BirthdayMonthExport.tsx` — presentational export layout (props: month cursor, entries, locale strings, isFa)
- In `BirthdayCalendar`, button mounts/renders export node (portal or off-screen), `waitForElementImages`, capture, download, tear down
- CSS module for print-like fixed width (~720–900px) so capture is stable

Respect `canViewBirthDate` (no export when locked).

### Files (frontend)

- `BirthdayCalendar.tsx` / `.module.css`
- `BirthdayMonthExport.tsx` (+ css) or colocated export layout
- `messages/fa.json`, `messages/en.json` — button labels, export title, busy/error strings

### Testing

- Manual: FA Jalali month with several birthdays; EN Gregorian; month with none; locked free permission.
- Optional: light unit test for “entries of month” filtering if extracted to a pure helper.

### Out of scope

- PDF/ICS
- Server-side render of the image
- Export of “selected day only” (month-only per request)

---

## 3. Landing MCP intro + guides article

### Landing

Add a short section component `McpTeaser` (name flexible) on the homepage between `KinshipTeaser` and `Updates` (or after Features if kinship already covers tools — **recommendation:** after `KinshipTeaser`, before `Updates`).

Content (i18n in `messages`):

- Eyebrow / title / 1–2 sentence body: ChatGPT (and other agents) can read *your* trees via MCP — ask kinship, look up people, without pasting spreadsheets.
- Primary link: `/guides/{slug}` (locale-aware)
- Secondary link: dashboard profile MCP settings when logged-in is optional; keep public CTA to the guide + register/login as appropriate (mirror `KinshipTeaser` patterns)

Keep it one job: introduce MCP and send readers to the guide. No setup dump on the first viewport; hero unchanged.

### Guide article

New MDX pair:

- `src/content/guides/fa/family-tree-mcp-chatgpt.mdx`
- `src/content/guides/en/family-tree-mcp-chatgpt.mdx`

Frontmatter: title, description, date `2026-11-28`, keywords (MCP, ChatGPT, شجره نامه / family tree AI), `translationOf` each other, `readingMinutes` ~7–9.

Article outline (both locales):

1. What MCP is in one paragraph (connector so ChatGPT can call your Family Tree tools)
2. What you can ask (examples)
3. Setup: ChatGPT custom MCP / OAuth; mention Profile → AI connection for personal tokens (Cursor)
4. Privacy: read-only scope `family-tree:read`; your account only
5. Tips: ask with full names; clarify homonyms
6. CTA to register / open profile MCP page

Auto-discovered by existing `getGuides` — no loader changes if slug files exist.

Optional: one FAQ entry pointing at the guide; one Updates bullet when shipping.

### Files

- `src/components/landing/McpTeaser.tsx` (+ css)
- `src/app/[locale]/(site)/page.tsx` — mount section
- `messages/en.json` / `fa.json`
- two MDX guides
- Optionally `docs/MCP.md` cross-link to the public guide URL

### Out of scope

- Video tutorial
- In-app MCP playground on the landing page

---

## Delivery order

1. Backend MCP presenters + tests (unblocks accurate ChatGPT answers)
2. Birthday month PNG export
3. Landing teaser + FA/EN guide

Frontend MCP profile UI already on `mcp` branch; coordinate merges so guide URLs and profile links match deployed MCP.

## Risks

| Risk | Mitigation |
|------|------------|
| Model still echoes `refs` | Strong INSTRUCTIONS; keep `refs` compact; put human text in `summary` first |
| Homonym errors | Explicit multi-match `summary`; never auto-pick |
| Birthday capture CORS on avatars | Same `waitForElementImages` / cacheBust path as poster; fall back to initials if image fails |
| Guide promises features not live | Publish guide when MCP endpoint is enabled in prod |

## Success criteria

- ChatGPT answers about people/relations contain **no** UUID strings in normal use.
- `get_relationship` answers include a named path and the correct kinship label from the API.
- User can download a month birthday PNG with grid + avatar list from the calendar.
- Homepage has a visible MCP intro; `/guides/family-tree-mcp-chatgpt` exists in FA and EN.
