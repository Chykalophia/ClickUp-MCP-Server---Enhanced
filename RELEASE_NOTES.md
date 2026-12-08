# Release Notes - ClickUp MCP Server Suite

## core 7.2.0 (December 2026)

intelligence 6.0.0 and shared 2.0.0 are unchanged.

### Changed: smaller task-list responses
`clickup_get_tasks`, `clickup_get_filtered_team_tasks` and `clickup_get_view_tasks`
returned ClickUp's task objects as sent, and ClickUp repeats every custom field's
full definition on every task. One page of 100 tasks measured 1.84 MB, 84% of it
custom fields, so a client could not read it directly.

- **Default output changed.** Custom fields with no value (`null`, `''`, `[]`)
  are dropped; `0` and `false` are kept. Each field keeps `id`, `name`, `type`
  and `value`. `drop_down` and `labels` keep only the selected options in
  `type_config.options`, so their values stay readable. In `type_config`,
  `currency` keeps `currency_type`, `emoji` (rating) keeps `code_point` and
  `count`, and `manual_progress` keeps `start` and `end`; other types lose
  `type_config`.
  The same page is now 429 KB. Everything else on the task is unchanged.
- **`include_custom_field_config: true`** returns the custom fields exactly as
  before. It has no effect with `detail: "summary"`, which has no custom fields.
  Use it, or `clickup_get_custom_fields`, when you need every option of a
  dropdown, for example to pick a new value.
- **`detail: "summary"`** returns `id`, `custom_id`, `name`, `parent`, `url`,
  dates, `status`, `priority`, `assignees`, `tags`, `list`, `folder` and `space`,
  with no description or custom fields: 59 KB for the same page. Use
  `clickup_get_task_details` for a task's full record.
- `last_page` is returned in every shape. `clickup_get_task_details`,
  `clickup_create_task` and `clickup_update_task` are unchanged.

## core 7.1.1 (November 2026)

intelligence 6.0.0 and shared 2.0.0 are unchanged. No tool or API changes.

### Dependencies
- **One copy of Express.** Core declared Express 4 while the MCP SDK depends on
  Express 5, so every install carried both. Core now uses Express 5, and an
  install drops from 133 to 109 packages, including the old Express 4 helpers
  (`debug` 2.6.9, `ms` 2.0.0, `mime` 1.6.0, `safe-buffer`, `array-flatten`,
  `utils-merge`, `methods`) (#92).

### Release process
- Published from CI with npm trusted publishing (OIDC) and signed provenance;
  no long-lived npm token. Tests pass on Node 18, 20 and 24 (#91).

## core 7.1.0 (November 2026)

intelligence 6.0.0 and shared 2.0.0 are unchanged.

### Fixes
- **Uploads work again.** `clickup_upload_attachment` and
  `clickup_create_entity_attachment` failed every time with
  `400 ATTCH_045 Request is not 'multipart/form-data'`. They sent no
  Content-Type at all; they now send `multipart/form-data` with the boundary
  the body uses (#89).
- The dependency conflict check fails closed when part of the graph can't be
  read, instead of reporting "no conflicts" (#88).

### Security (all modes)
- Caller-supplied IDs can no longer rewrite ClickUp endpoint paths (`../`, `?`,
  `#`). Every path segment is encoded, IDs are validated at the tool boundary,
  and the client refuses any request that would leave
  `api.clickup.com/api/v2|v3` (#88).
- Uploads are hardened: `file_url` is SSRF-guarded at the DNS lookup with a
  check on every redirect, `file_data` decodes strictly, and `file_path` reads
  are bounded (#88).

### Features
- **Hosted mode** (`clickup-mcp-server-http`). The same tools over Streamable
  HTTP behind "Sign in with ClickUp", for clients that can't start a local
  process, such as claude.ai on the web and mobile. Each person's calls run with
  their own ClickUp token, access is allowlisted, and the server refuses to
  start without an allowlist. Setup and security model:
  `packages/core/docs/HOSTED_SERVER.md` (#88).

## November 2026 release: core 7.0.0, intelligence 6.0.0, shared 2.0.0

These ship together with the 7.0.0 core changes described below.

### Features
- **Task cards (MCP Apps).** In hosts that support MCP Apps, such as Claude and
  ChatGPT, `clickup_get_tasks`, `clickup_get_task_details`, `clickup_create_task`,
  `clickup_update_task` and `clickup_get_filtered_team_tasks` now render an
  interactive card. A task shows its status color, priority, due countdown,
  time tracked, assignee avatars, subtask and checklist progress, the
  description rendered from Markdown, and sections for subtasks, checklists,
  custom fields, relationships and watchers. A list is grouped by status, with
  an overdue/due-today summary, a filter box, expandable previews and a
  drill-down into the full task. Cards can refresh from ClickUp, show what a
  create or update changed, and follow the host's theme, time zone and
  fullscreen mode. Other clients get the same text result as before.

### Security
- **intelligence 6.0.0 (breaking):** `clickup_add_processing_rule` no longer runs
  JavaScript passed in its `condition` and `action` arguments (it used
  `new Function`, so anything that could reach the tool could run code in the
  server). Rules are now declarative: `condition: { field, operator, value }`
  with `equals`, `not_equals`, `contains` or `exists` on a dot path into the
  event data, and `action: { type: "log", message? }`.
- `clickup_process_webhook` now verifies ClickUp's `X-Signature` (HMAC-SHA256,
  hex) when `validateSignature` is true and fails closed when the signature or
  secret is missing (contributed in PR #60).
- `qs` pinned to 6.17.1 (GHSA-6pq8-jhm2-2vcw). `npm audit --omit=dev` is clean.

### Fixes
- The intelligence server sent raw zod objects as `inputSchema` for 18 tools,
  which clients cannot read, and never parsed arguments, so defaults were not
  applied. Every tool's schema is now published as JSON Schema and arguments are
  validated strictly. Unknown keys are rejected in nested objects too, so a
  misspelled key such as `task.descripton` is an error instead of being silently
  dropped. Passthrough objects and union branches stay open (#72).
- The core server now exits on SIGTERM. Before, a SIGTERM listener in the rate
  limiter replaced Node's default exit, so a client that stopped the server
  with SIGTERM left an orphaned process behind (#62).
- The folder and checklist resources return real data instead of stubs.
  **Breaking (core 7.0.0):** the `clickup://checklist/{checklist_id}/items` resource is removed, because
  ClickUp has no endpoint for reading one checklist; read a task's checklists,
  items included, from `clickup://task/{task_id}/checklist` instead.
- On HTTP 429 the core client now waits until ClickUp's documented
  `X-RateLimit-Reset` instead of a fixed one second when no `Retry-After`
  header is sent.

### Dependencies
- zod 3 to 4 across all packages (Dependabot). shared 2.0.0 is a major bump
  because its exported schemas are now zod 4 schemas. Other updates: fast-uri,
  follow-redirects, @hono/node-server, ip-address and body-parser.

## Version 7.0.0 - Core Tool Loading and Runtime Toolset Catalog

**Affects**: `@chykalophia/clickup-mcp-server` (core)

### Breaking change: only core tools are published by default

Until 6.x every tool (157) was published in `tools/list` on connect — about
173 KB, roughly 43k tokens of context before the first prompt, re-sent on every
reconnect. 7.0.0 still **registers** every tool but **enables** only a core set
by default:

- **Core mode (default):** 17 tools, ~29 KB `tools/list` (~83% smaller than 6.x).
  Core: workspace hierarchy, task search/read/create/update, task comments,
  custom fields, timers (plus `clickup_find_member` / `clickup_move_task` when
  present).
- **Restore the old behaviour with `CLICKUP_TOOL_MODE=all`.** With
  `CLICKUP_TOOLSETS` also set, `all` mode enables exactly those toolsets, as
  `CLICKUP_TOOLSETS` did in 6.x.
- `CLICKUP_TOOLSETS` in core mode adds whole toolsets on top of core and accepts
  profiles: `pm`, `time`, `chat`, `docs`, `admin`. `CLICKUP_TOOLSETS=all` still
  enables everything. If no name resolves (in either mode), the server warns on
  stderr and falls back to core (6.x fell back to all).
- The declared Node.js floor is now 18.14.0 (`engines`), the minimum Jest 30
  supports.
- The `clickup-mcp-server-efficiency` bin (`bin/clickup-mcp-server-efficiency.js`)
  and the `build/index-efficiency-simple.js` entry point are now aliases of the
  main server. Its separate tools
  `clickup_find_chat_channels`, `clickup_get_workspace_overview` and
  `clickup_analyze_workflow_efficiency` are gone: use
  `clickup_search_chat_channels`, `clickup_get_workspace_hierarchy` and the
  catalog tools instead.

### New: catalog tools (always on)

- `clickup_list_toolsets` — toolsets, their tools, enabled state, and a
  `unique` flag for capabilities most ClickUp MCP servers lack; optional JSON
  schemas per toolset.
- `clickup_enable_toolset` — enable/disable toolsets at runtime; the server
  emits `notifications/tools/list_changed`.
- `clickup_call_tool` — run any registered tool (enabled or not) with the same
  strict parameter validation as a direct call.

### Also new

- **Tool annotations** on every tool: `title`, `readOnlyHint`,
  `destructiveHint`, `idempotentHint`, `openWorldHint`, inferred centrally from
  tool names with an override table.
- **Confirmation for destructive tools** via MCP elicitation when the client
  advertises form elicitation (`elicitation.form`, or the older empty
  `elicitation: {}`); other clients behave as before.
  `CLICKUP_CONFIRM_DESTRUCTIVE=false` disables it.
- **Server `instructions`** in the `initialize` response, and `title` /
  `websiteUrl` in `serverInfo`.
- Toolset tool counts are derived from what actually registers, not a
  hand-maintained table. `TOOLSETS[...].count` and `TOTAL_TOOL_COUNT` were
  removed from `tools/toolsets.ts`.

See [docs/guides/TOOL_LOADING.md](docs/guides/TOOL_LOADING.md).

## Version 7.0.0 (continued) - Comment Formatting

**Status**: Merged, unreleased
**Affects**: `@chykalophia/clickup-mcp-server` (core)

### Overview

Everything a markdown comment is supposed to render, verified against the live
ClickUp API rather than assumed. `@mentions` gain a markdown spelling, the
converter starts using ClickUp's real block types instead of faking them with
bold text and bullet characters, and five long-standing formatting defects are
fixed.

### ✨ Features

- **`@mentions` now have a markdown spelling.** Write `@[Display Name](userId)`
  anywhere in `comment_text` and it is converted to a real tag block
  (`{type:"tag", text:"@Jane", user:{id:81344}}`) before the request is sent, so
  it notifies like any other mention. Applies to `clickup_create_task_comment`,
  `clickup_create_list_comment`, `clickup_create_chat_view_comment`,
  `clickup_create_threaded_comment` and `clickup_update_comment`.

  Previously a mention meant hand-building the `comment` block array, and blocks
  take precedence over `comment_text` — so mentioning someone cost you every
  heading, list and code block in the same comment. **Mentions and Markdown are
  no longer a trade-off**, and the tool descriptions now say so; the old wording
  ("structured comment blocks for @mentions") pushed callers into flattening
  structured comments to plain text in order to tag a person.

  Verified against the live API: ClickUp stores the block as
  `{"type":"tag","text":"@Peter"}` and resolves the ID to the member's full name
  in the rendered `comment_text`, with the rest of the comment's formatting
  intact. Mentions inside a heading or a list item are converted too, rather
  than left as literal syntax.

  The target must be digits only. `[text](https://example.com)` and
  `@[text](not-a-number)` are still ordinary links.

- **Markdown comments now use ClickUp's real block types.** ClickUp carries
  block-level formatting on the `"\n"` that terminates a line, and the converter
  never used it — so every comment this server generated from markdown was a flat
  paragraph wearing a costume:

  | Markdown | Was posted as | Now posted as |
  | --- | --- | --- |
  | `# Heading` | bold text | real heading (`header: 1-3`) |
  | `- item` | the literal character `• ` | real bullet list block |
  | `1. item` | the literal text `• . item` | real ordered list block |
  | `> quote` | a literal `> ` prefix | real blockquote block |
  | ` ```js ` fence | the *inline* code attribute | real code block, language kept |

  All five verified against the live API, which echoes each attribute back
  unchanged. Markdown tables remain literal pipe text — ClickUp's comment model
  genuinely has no table block.

- **`comment_markdown` on read now reconstructs those blocks.** The reverse
  conversion ignored block-level attributes, so headings, lists, quotes and code
  blocks came back as undifferentiated lines. A comment written as markdown now
  reads back with its formatting intact (headings deeper than `###` clamp to
  level 3, and ordered lists renumber from 1), and tag blocks round-trip to
  `@[Name](userId)` when the API returns a user ID.

### 🐛 Bug Fixes

- **Markdown links duplicated their URL as trailing plain text.** The markdown
  tokenizer split on a regex whose link alternative used *capturing* inner
  groups, and `String.split` emits every capture — so
  `[link](https://example.com)` produced the link block **plus** a stray
  `https://example.com` text block in the comment body. Inner groups are now
  non-capturing, which also removed a dead branch that existed to paper over
  half of the same leak.

- **Ordered list markers were mangled.** `^[-*+\d.]\s*` matched a single
  character, so `1. Item` had only the `1` stripped and posted as `• . Item`
  (and `10. Item` as `• 0. Item`).

- **Inline code inside a list item split the line.** `ensureCodeBlockSeparation`
  treated the inline `code` attribute as a code block and injected its separator
  newline into the bullet's own text block, so ``- `x` in a list`` posted as a
  bare bullet followed by the text on the next line. Only real `code-block`
  attributes trigger the separator now.

- **Fenced code blocks gained a blank first line.** The `"\n"` marker carrying
  the `code-block` attribute *is* the block terminator, and it was itself being
  given a separator.

- **`clickup_get_workspaces` pointed at a tool that does not exist.** Its
  `include_members` description told callers to use `clickup_get_workspace_members`
  to look people up; no such tool is registered in this server. It now names
  `clickup_get_list_members`, and says when turning `include_members` on is in
  fact the right call (resolving a user ID for an `@mention`).

### 📝 Documentation

- `docs/guides/CLICKUP_COMMENT_FORMATTING.md` documents the
  newline-carries-the-block-attribute model, and gains a verified table of what
  ClickUp comments do and do not render.

## Version 6.0.0 - Full API Routes Overhaul (audit against current ClickUp API)

**Release Date**: July 21, 2026
**Status**: Production Ready
**Affects**: `@chykalophia/clickup-mcp-server` (core)

### Overview

Every route and tool in the core server was audited against the current ClickUp
REST API (v2 + v3 OpenAPI specs, May 2026) with independent adversarial
verification of each finding (186 confirmed of ~192 reported). All confirmed
request/response mismatches were fixed, ~40 tools that called endpoints that do
not exist in the ClickUp API were removed, and documented endpoints that were
missing from the server were added. The server now registers 157 tools, all
backed by real, documented ClickUp endpoints.

### Critical fixes

- **Task descriptions**: markdown was sent as `markdown_content`; the API field
  is `markdown_description`. Markdown descriptions were silently dropped by
  ClickUp on every create/update (including bulk).
- **Chat rewritten for API v3**: previous paths (`/team/{id}/chat/...`) never
  existed. All chat tools now use `/api/v3/workspaces/{workspace_id}/chat/...`
  with correct bodies, `{data, next_cursor}` envelopes, and cursor pagination.
- **List-from-template**: `/list/template/` -> `/list_template/` (was a
  guaranteed 404 for both folder and space variants).
- **Goals key results**: correct `key_result` endpoints, `steps_*` fields,
  response envelope, and type enum (`percentage`/`automatic`).
- **Webhooks**: real event enum (27 events + `*`), location scoping, full-body
  updates, real delivery payload schema, raw-body HMAC verification.
- **Views**: real filter grammar (`op`/`values`), full-object PUT semantics,
  real settings/divide/columns fields, 0-indexed page, team-level views.
- **Attachments**: rebuilt on the two real endpoints (v2 multipart upload with
  the `attachment` form field; v3 parent-entity attachment listing).
- **Custom fields**: removed create/update/delete field-definition tools (no
  such API), real type vocabulary, `value_options`, workspace-level listing.
- **Dependencies**: correct `depends_on`/`dependency_of` semantics (direction
  was inverted), query-param delete, reads via task `dependencies` arrays.
- **Docs v3**: correct create-doc body (`parent`, `visibility`, `create_page`),
  `next_cursor` pagination, real `content_format` values, `content_edit_mode`
  append/prepend, `pageListing`; removed unsupported update/delete/sharing/
  template tools.
- **Time tracking**: single-object running-timer response, `end` field on
  update, `tag_action`, required `duration`, start-timer body params.
- **Client/auth**: OAuth `Bearer` vs raw `pk_` token handling, `Retry-After`
  honored as a minimum wait, `ECODE` surfaced in errors, 429 retry.

### New tools (documented endpoints previously missing)

Workspace-wide task search, native task merge, task tags add/remove,
task-from-template, get folder, folder-from-template, list members, space
create/update/delete + space tag CRUD, Everything-level (team) views,
workspace custom fields, single time entry + time-entry tags, doc pageListing,
whoami, user groups, workspace plan, and custom roles.

### Verification

178/178 jest tests pass; strict typecheck of the client/schema/util layers is
clean; live MCP handshake registers all 157 tools.

## Version 5.0.3 - Fix `clickup_update_task` Assignees (silent watcher bug)

**Release Date**: May 12, 2026
**Status**: Production Ready
**Affects**: `@chykalophia/clickup-mcp-server` (core)

### 🐛 Bug Fix

`clickup_update_task` previously sent `assignees` as a flat array of user IDs
on `PUT /task/{task_id}`. ClickUp's Update Task endpoint expects a delta
envelope (`{ "add": [...], "rem": [...] }`), not a flat array — Create Task is
the only endpoint that takes a flat array.

ClickUp accepted the malformed body with HTTP 200 and silently routed the
target users into the task's **watcher list** instead of assigning them. No
error was surfaced; downstream sprint-board "My Tasks" filters, assignee
notifications, automations, and reporting all broke quietly.

### 🔧 Change

`TasksClient.updateTask` now:

1. Reads the task's current assignees with `GET /task/{task_id}`.
2. Diffs against the desired set passed in `params.assignees`.
3. Sends `assignees: { add, rem }` only when the delta is non-empty.
4. Omits the field entirely when the caller doesn't pass `assignees`, so
   pure name/status/etc. updates skip the read-before-write entirely.

The public schema of `clickup_update_task` is unchanged — callers still pass
`assignees: number[]` (the desired set). The translation to ClickUp's delta
envelope is internal.

### ✅ Tests

7 regression tests in `update-task-assignees.test.ts` pin the PUT body shape:

- Adding a user to a task with no assignees → `{ add: [X], rem: [] }`
- Adding while preserving existing → `{ add: [Y], rem: [] }`
- Replacing assignees → `{ add: [Y], rem: [X] }`
- Empty array → unassigns everyone (`{ add: [], rem: [X] }`)
- Idempotent re-apply → no `assignees` field in PUT body
- `assignees` omitted → no read-before-write, no `assignees` in PUT body
- Pin: never sends a flat array (the regression that caused the bug)

Full suite: **171 → 178 tests, all passing.**

---

## Version 5.0.2 - Add Time-in-Status Endpoints (lenient schema)

**Release Date**: May 11, 2026
**Status**: Production Ready
**Affects**: `@chykalophia/clickup-mcp-server` (core)

### ✨ New Tools

- **`clickup_get_task_time_in_status`** — fetch a single task's current status
  (with elapsed time) plus full `status_history`. Wraps
  `GET /task/{task_id}/time_in_status`.
- **`clickup_get_bulk_tasks_time_in_status`** — fetch time-in-status for 2–100
  tasks in one call. Wraps `GET /task/bulk_time_in_status/task_ids`.
  - Builds the query string with `URLSearchParams` so repeated `task_ids` params
    are emitted in the form ClickUp accepts (`?task_ids=a&task_ids=b`); axios's
    default `task_ids[]=…` serialization would be rejected.

Both tools require the workspace's **"Total time in Status" ClickApp** to be
enabled; otherwise ClickUp returns an error which is surfaced to the caller.

### 🐛 Schema Bug Fix

The most common reason peer MCP wrappers failed against these endpoints was a
schema that marked `status_history[i].orderindex` as **required**. ClickUp's
API legitimately omits `orderindex` on some history entries (observed across
many tasks in production workspaces), causing the wrapper to reject otherwise
valid 200 responses with `MCP error -32602: Output validation error`.

This release lands the endpoints with a deliberately **lenient response
schema**:

- `status_history[i].orderindex` is **optional** and accepts both `number`
  and `string` (ClickUp emits both).
- `current_status`, `total_time.by_minute`, `total_time.since`, and every
  per-entry field are optional.
- Top-level and per-entry `passthrough()` preserves forward-compat fields
  rather than dropping or rejecting them.

Validation tightening is reserved for the request side — output validation
treats the ClickUp API contract as ground truth.

### ✅ Tests

- 8 new regression tests in `time-in-status.test.ts` covering:
  - Fully-populated single-task response
  - Single-task response with no `orderindex` on a history row (the bug case)
  - `orderindex` as both `number` and `string`
  - Missing `current_status` / empty `status_history`
  - Forward-compat unknown-field pass-through
  - Bulk map shape with `orderindex` and without (per-row mixed)
  - Empty bulk response

162/162 unit tests pass. 0 npm audit vulnerabilities.

---

## Version 5.0.1 - Fix @mention Support in Task Comments

**Release Date**: May 10, 2026
**Status**: Production Ready
**Affects**: `@chykalophia/clickup-mcp-server` (core)

### 🐛 Bug Fixes

- **`clickup_create_task_comment` now supports `@mentions`.** The Zod schema for comment blocks
  declared only `text` and `attributes`, so Zod's default-strip behavior silently dropped
  `type` and `user` fields before the request reached ClickUp's API. As a result, every
  `{type:"tag", user:{id}}` block was reduced to plain text and rendered as literal `@Name`
  in the UI, never as a clickable mention. The schema now explicitly supports both
  ClickUp-documented mention shapes and uses `.passthrough()` for forward compatibility:
  - **Canonical (recommended):** `{type:"tag", user:{id:<userId>}}` — reliably triggers
    native ClickUp mention notifications.
  - **UI fallback:** `{type:"tag", text:"@Full Name"}` — accepted but notification behavior
    may be less reliable.
  - **Combined:** `{type:"tag", text:"@Full Name", user:{id:<userId>}}` — most defensive.
  - **Emoticon:** `{type:"emoticon", emoticon:{code:"1f389"}}`.
- **Tag/emoticon blocks no longer have synthesized `attributes:{}`** injected by
  `processCommentBlocks` / `ensureCodeBlockSeparation`. Per ClickUp's spec, these block
  types don't carry attributes — round-trip now matches the official shape exactly.

### 🔒 Validation Tightening

- `comment.user.id` and `assignee` parameters on `clickup_create_task_comment` now enforce
  `z.number().int().positive()` — rejecting floats and non-positive values at the boundary
  rather than letting ClickUp 400 later.

### 📦 Dependencies

- `axios` 1.15.0 → 1.16.0
- `hono` 4.12.12 → 4.12.18
- `fast-uri` 3.1.0 → 3.1.2
- `ip-address`, `express-rate-limit`, `uuid`, `jest-junit` bumped via dependabot

### ✅ Tests

- 6 new regression tests in `clickup-comment-formatter.test.ts` lock in:
  - UI-shape tag pass-through
  - API-docs-shape tag pass-through (with explicit `not.toHaveProperty('attributes')`)
  - Combined tag pass-through
  - Emoticon block pass-through
  - Empty-input no-op
  - Forward-compat unknown-key pass-through

---

## Version 5.0.0 - Code Quality, Security & Reliability Overhaul

**Release Date**: April 12, 2026
**Status**: Production Ready

### ⚠️ Breaking Changes

- **Doc CRUD tools now require `workspace_id`** (fixes #4 — these endpoints were returning 404 without it).
  Affected tools: `clickup_get_doc`, `clickup_update_doc`, `clickup_delete_doc`, `clickup_create_doc_page`,
  `clickup_update_doc_page`, `clickup_delete_doc_page`, `clickup_get_doc_sharing`, `clickup_update_doc_sharing`.
- **`ClickUpClient` HTTP method generics** changed from `<T = any>` to `<T = unknown>`. Callers must
  now specify a type parameter or accept `unknown` (which requires explicit narrowing).

### 🔒 Security

- **API token leak prevention**: 56 `console.error` calls in client files now log only `error.message`,
  preventing axios error objects (which include the `Authorization` header) from being logged.
- **Request timeout**: Added 30s timeout to base `ClickUpClient` to prevent indefinite hangs.
- **Singleton client**: `createClickUpClient()` now returns a cached singleton (was creating duplicate
  axios instances per tool file).
- **`getApiToken()` helper**: Replaces unsafe `process.env.CLICKUP_API_TOKEN!` non-null assertions
  across all enhanced clients.
- **Sanitized error responses**: Added `mcpError()` and `resourceError()` helpers; standardized 200+
  catch blocks to use them. Error messages no longer expose raw axios error objects.
- **minimatch ReDoS** vulnerability fixed via npm audit (and ongoing dependabot updates).
- **0 npm audit vulnerabilities**, **0 semgrep findings**.

### 🐛 Bug Fixes

- **#4** — Doc CRUD endpoints (`updateDoc`, `deleteDoc`, `getDoc`, page operations, sharing) were
  returning 404 because they were missing `/workspaces/{workspaceId}` in the URL path.
- **`getGoalStatus`** progress calculation was always showing ~100% (was dividing raw timestamps).
- **`getSubtasks`** silently returned `[]` on API errors. Now propagates errors to the caller.
- **`updateWebhook`** and **`updateAttachmentMetadata`** were dropping falsy-but-valid values
  (e.g., couldn't clear `secret` to empty string). Now use `!== undefined` checks.
- **`validateGoalDate`** was comparing seconds-based timestamps against `Date.now()` in milliseconds.
- **`bulkSetCustomFieldValues`** partial failures were reported as success in tool output.
- **`create_time_entry`** now validates that either `duration` or `stop` is provided.
- **`create_timer_entry`** no longer creates a phantom 1ms time entry before starting the timer.
- **`delete_doc`** no longer fails when the user has delete but not read permission (pre-fetch is
  now optional).
- **`hasMarkdown`** regex was matching any string containing `-`, `()`, or `[]` as markdown. Now
  uses proper markdown patterns.
- **Bulk task description destructuring** — `const { ...rest } = task` was a no-op; now properly
  excludes `description` when `markdown_content` is provided.

### ⚡ Performance

- **Bulk operations parallelized** with concurrency-limited `Promise.allSettled` (concurrency 5):
  - `bulkCreateTasks`, `bulkUpdateTasks`, `bulkSetCustomFieldValues`
  - 50-task bulk operations are roughly 5–10× faster.
- **Singleton ClickUpClient** eliminates 10+ duplicate axios instances across tool files.
- **`EnhancedDocsClient`** and **`EnhancedCustomFieldsClient`** now use the shared `ClickUpClient`
  axios instance (was bypassing it with raw `axios` calls — losing timeouts, interceptors, and
  retry logic).

### 🛡️ Type Safety & Validation

- **API response validation** with Zod schemas via new `validateResponse()` utility. Validates the
  envelope shape of 20+ client methods (tasks, comments, spaces, lists, folders, goals, time
  entries, views, webhooks). API contract changes now fail fast with descriptive errors instead
  of silent `undefined` access.
- **Standardized error handling**: ~150 catch blocks across 14 tool files migrated from
  `catch (error: any)` to `catch (error: unknown)` + `mcpError(operation, error)`.
- **Resource error handling**: New `resourceError()` helper for MCP resource handlers (which
  must throw, not return error objects).

### 🧹 Refactoring & Cleanup

- **Deleted ~3,500 lines of dead code**:
  - `helper-tools.ts`, `context-aware-suggestions.ts` — never registered
  - `webhook-tools.ts` (old) — superseded by `webhook-tools-setup.ts`
  - `test-task-update.ts` — debug tool
  - 4 empty stub files (`app.ts`, `lists.service.ts`, `lists.controller.ts`, `lists.routes.ts`)
- **Split `task-tools.ts`** (1,106 lines) into 4 focused modules:
  - `workspace-tools.ts` (workspace + auth)
  - `list-folder-tools.ts` (list/folder CRUD)
  - `bulk-task-tools.ts` (bulk + merge operations)
  - `task-tools.ts` (core task CRUD)
- **Consolidated entry points** — `index-enhanced.ts` is now the canonical server; `index.ts` is
  a thin re-export. Added missing `setupChatTools` to `index-enhanced.ts`.
- **Doc tool naming consistency** — added `clickup_` prefix to 4 tools in `doc-tools.ts`.

### 📊 Audit Results

- **TypeScript**: 0 errors
- **Semgrep**: 0 findings
- **ESLint**: 0 errors, 0 warnings
- **npm audit**: 0 vulnerabilities

### 📈 Diff Stats

Roughly **-3,000 net lines** across 30+ commits, while adding response validation, error handling,
and bug fixes.

---

## Version 4.1.0 - Documentation & Intelligence Release

**Release Date**: September 1, 2025  
**Status**: Production Ready

### 🚀 Major Features

#### Complete Documentation Ecosystem
- **API Documentation**: 100% coverage of 21 intelligence tools
- **Interactive Documentation**: Swagger UI with live API exploration
- **Developer Guides**: 6 comprehensive guides (35,000+ words)
- **Deployment Documentation**: Production-ready deployment guides
- **Troubleshooting**: Complete diagnostic and resolution procedures

#### AI-Powered Intelligence Package
- **Project Health Analyzer**: Real-time health scoring and risk assessment
- **Smart Sprint Planner**: AI-optimized sprint planning with capacity analysis
- **Task Decomposition Engine**: Intelligent task breakdown and sizing
- **Resource Optimizer**: Team workload balancing and skill matching
- **Workflow Intelligence**: Pattern analysis and automation recommendations

### 📦 Package Structure

#### Core Package: `@chykalophia/clickup-mcp-server@4.0.0`
- 177+ core tools with complete ClickUp API coverage
- Production-grade security (zero vulnerabilities)
- GitHub Flavored Markdown support
- Comprehensive error handling and validation

#### Intelligence Package: `@chykalophia/clickup-intelligence-mcp-server@4.1.0`
- 21 AI-powered tools for project intelligence
- Real-time data processing engine
- Advanced analytics and reporting
- Machine learning-based recommendations

#### Shared Package: `@chykalophia/clickup-mcp-shared@1.0.0`
- Common types and schemas
- Validation helpers
- Cross-package consistency utilities

### ✅ Quality Assurance

#### Testing & Validation
- **Core Tests**: 144/144 passing (100% success rate)
- **Security Tests**: 34/34 passing (comprehensive security validation)
- **Build Validation**: All packages compile successfully
- **Integration Tests**: End-to-end workflow validation

#### Code Quality
- **TypeScript**: Strict mode with comprehensive type safety
- **Linting**: ESLint validation with minimal warnings
- **Security**: Zero vulnerabilities in dependency audit
- **Documentation**: Complete API reference and developer guides

### 🔧 Technical Improvements

#### Performance Enhancements
- Optimized API call patterns (50-70% efficiency gains)
- Intelligent caching strategies
- Bulk operations for improved throughput
- Real-time processing with <2s latency SLA

#### Developer Experience
- Complete monorepo architecture
- Automated build and test processes
- Comprehensive documentation with examples
- Interactive API exploration tools

### 📋 Migration Guide

#### From Previous Versions
- All existing tools maintain backward compatibility
- New namespaced tool names (prefixed with `clickup_`)
- Enhanced error handling and validation
- Improved response formats with structured data

#### Installation
```bash
# Core package only
npm install @chykalophia/clickup-mcp-server

# Intelligence package
npm install @chykalophia/clickup-intelligence-mcp-server

# Full suite
npm install @chykalophia/clickup-mcp-server @chykalophia/clickup-intelligence-mcp-server
```

### 🔒 Security

#### Security Features
- Input validation and XSS prevention
- HMAC webhook signature validation
- Rate limiting (1000 API, 100 webhook, 10 upload/min)
- File upload security with path traversal prevention
- Secure token handling and validation

#### Compliance
- Zero security vulnerabilities
- Production-grade error handling
- Comprehensive audit logging
- Secure configuration management

### 📚 Documentation

#### Available Documentation
- **API Reference**: Complete tool documentation with examples
- **OpenAPI Specification**: Interactive Swagger UI documentation
- **Developer Guides**: Architecture, development, testing, contributing
- **Deployment Guides**: Production deployment strategies
- **Troubleshooting**: Comprehensive diagnostic procedures

#### Access Points
- `/docs/api/` - API reference documentation
- `/docs/openapi/` - OpenAPI specifications
- `/docs/interactive/` - Interactive Swagger UI
- `/docs/developer/` - Developer guides
- `/examples/` - Working code examples

### 🎯 Next Steps

#### Upcoming Features
- Enhanced AI capabilities
- Additional integration patterns
- Performance optimizations
- Extended analytics and reporting

#### Community
- Open source contributions welcome
- Comprehensive contributing guidelines
- Active issue tracking and resolution
- Community feedback integration

---

**For technical support and documentation, visit the project repository and documentation sites.**
