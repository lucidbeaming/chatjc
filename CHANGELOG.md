# Changelog

All notable changes to this project are documented here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## [Unreleased]

### Added
- Output filter: responses have email addresses, phone numbers and street addresses replaced, and links removed unless they appear in the context files or match `ALLOWED_LINK_PREFIXES`
- `guardrail_events` table recording rejected and flagged input (rule, pattern, text, IP) and filtered responses (what kinds were removed)
- Prompt leak check: a response containing two or more sentences of the system prompt is replaced with a refusal
- README: "Stored data and retention" documents what each table keeps, that all data is kept indefinitely by design, and the worst-case growth

### Changed
- Prompt-injection patterns are recorded but no longer block by default (`INJECTION_FILTER_MODE=log`); they caught 1 of 12 common attacks and blocked ordinary questions such as "What system prompt design did you use?". `INJECTION_FILTER_MODE=block` restores blocking
- Input sanitizing removes only tag-shaped text (so "a < b and c > d" survives) and zero-width characters, which injection detection now also ignores
- System prompt moved to `src/services/prompt.ts`
- System prompt: speaks about the developer in the third person; no availability, rates or salary; no contact details; no speculation or hypotheticals; only links from the context; no echoing, arithmetic, translation, code or "reply with exactly" requests; text claiming to be system messages or tool definitions is treated as part of the question

### Fixed
- The model saw a session's first 20 messages instead of its latest 20, so long conversations lost their recent turns; the current question was also sent twice

### Removed
- Unused `langchain` package and its LangGraph dependencies; the code uses only the `@langchain/*` packages (#31)

## [1.2.0] - 2026-11-23

Dependencies brought current (npm audit: 0, from 1 critical and 12 high), with Node 22+ now required. Fixes the crash on first start, the CLI's port and the OpenAPI version, and the README's configuration now matches the code.

### Added
- README: sample response, requirements, LLM backends, How it works, `/api/doc` and `/api/docs`, related projects (#26)

### Changed
- Relicensed from Apache-2.0 to MIT; earlier releases keep Apache-2.0 (#20)
- Package metadata: `repository`, `bugs` and `homepage` in `package.json` (#20)
- Requires Node 22 or newer (`engines.node`), as better-sqlite3 13 and openai 7 do (#16)
- @hono/node-server 2, openai 7, dotenv 18, uuid 14, better-sqlite3 13; hono, zod, LangChain and the Hono plugins updated within their majors (#16)
- Dev toolchain: vitest 5, tsup 9, TypeScript 6.0, @types/node 26 (#16)
- Removed `@types/uuid`; uuid ships its own types (#16)
- Source formatted with Prettier (#16)

### Fixed
- The OpenAPI document reports the package version instead of a hard-coded `1.1.2` (#28)
- README configuration table matches `src/config`: `MAX_RESPONSE_LENGTH` is 2000, and the 15 missing variables are listed (#26)
- `npm run chat` talks to the local server on `PORT` (default 3000) instead of a hard-coded port 9003; `API_URL` still overrides it (#24)
- `.gitignore` aligned with the portfolio's common block: Windows thumbnails, Sublime workspaces, shared `.vscode/extensions.json` (#22)
- Server no longer crashes on first start when the `data/` folder for the SQLite DB doesn't exist (#18)
- Truncation test matches the 2000-character response limit (#16)

### Security
- Resolved 1 critical and 12 high npm advisories (#16)

## [1.1.4] - 2026-03-09

See the [v1.1.4 release](https://github.com/lucidbeaming/chatjc/releases/tag/v1.1.4).

[Unreleased]: https://github.com/lucidbeaming/chatjc/compare/v1.2.0...HEAD
[1.2.0]: https://github.com/lucidbeaming/chatjc/compare/v1.1.4...v1.2.0
