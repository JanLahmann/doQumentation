# doQumentation — Project Handoff

> Pre-April-2026 resolved items and Phase 1 addon-implementation detail live in [`PROJECT_HANDOFF_ARCHIVE.md`](./PROJECT_HANDOFF_ARCHIVE.md). Add new TODO/Resolved entries here; archive when older than ~6 weeks.

---

## What is doQumentation

An **open-source website for IBM Quantum's tutorials and learning content**, built as part of the [RasQberry](https://github.com/JanLahmann/RasQberry-Two) educational quantum computing platform.

All content comes from IBM's open-source [Qiskit documentation](https://github.com/Qiskit/documentation) repository (CC BY-SA 4.0). IBM's web app serving that content is closed-source. doQumentation provides the open-source frontend — adding the website, Binder-based code execution, multiple deployment options, and usability features like automatic credential injection and simulator mode.

**Three deployment tiers:**

| Tier | URL | Code execution |
|------|-----|----------------|
| **GitHub Pages** | [doqumentation.org](https://doqumentation.org) | Remote via [Binder](https://mybinder.org) or [IBM Code Engine](https://doqumentation.org/jupyter-settings#code-engine) |
| **Docker** | [ghcr.io/janlahmann/doqumentation](https://github.com/JanLahmann/doQumentation/pkgs/container/doqumentation) | Local Jupyter + Qiskit |
| **RasQberry Pi** | `http://rasqberry.local` | Local Jupyter + Qiskit, offline capable |

**Content:** 42 Tutorials, 171 Guides, 160 Course pages (14 courses), 14 Modules, 11 Qiskit Addon tutorials (~397 pages). Qiskit Addons are built and URL-accessible (`/qiskit-addons/...`) but currently hidden from navbar and main sidebar.

**Live:** [doqumentation.org](https://doqumentation.org) | **Repo:** [JanLahmann/doQumentation](https://github.com/JanLahmann/doQumentation) | **License:** Apache 2.0 (code) + CC BY-SA 4.0 (content)

---

## Architecture Decisions

- **Docusaurus 3.x** (not Next.js, Hugo) — purpose-built for docs, native MDX, auto sidebar, static export. IBM's frontend is Next.js but closed.
- **thebelab 0.4.x** (not JupyterLite, Voilà) — connects static HTML to any Jupyter kernel. JupyterLite can't run Qiskit (Rust extensions). Pin `thebelab@0.4.0` — 0.4.15 doesn't exist on npm.
- **Content transformation** (not Docker mirroring) — IBM's Docker preview lacks navigation/search. We transform their MDX to Docusaurus MDX (95% compatible).
- **Single codebase, three deployments** — runtime detection handles environment differences. Only the Jupyter endpoint differs.

---

## Features

### Content Sync (`scripts/sync-content.py`)
- Upstream tracked as git submodule (`upstream-docs/` → [Qiskit/documentation](https://github.com/Qiskit/documentation)). Sparse-clone fallback for environments without the submodule. Transforms MDX, converts notebooks (custom converter, no nbconvert), generates sidebars from `_toc.json`.
- **Freshness report**: `python scripts/sync-content.py --freshness-report PATH` writes a markdown report of EN-vs-upstream drift + per-locale staleness counts. Reads only `src/config/upstreamFileMeta.json` and `translation/status.json` — no submodule access required, fast and side-effect-free. Useful in PR bodies, ad-hoc inspection, or piped into `$GITHUB_STEP_SUMMARY` from a workflow. **Caveat since v2 (2026-09-06)**: its per-locale staleness counts come from `status.json`'s `source_hash`, which nothing updates any more (see the v2 entry under Active TODO); real staleness is `translation/v2/update.py --locale XX`.
- **Rolling back a bad sync**: revert the merge commit on `main` (GitHub "Revert" button or `git revert -m 1 <merge-sha> && git push`). `deploy.yml` republishes the prior site within ~5 min; translated locales follow on the next `deploy-locales.yml`. The submodule pointer travels with the revert, so subsequent `sync-content.py` runs replay against the rolled-back upstream until the underlying issue is fixed.
- **Stale-translation refresh** — *superseded 2026-09-06 by the v2 PO pipeline*: see [`translation/v2/README.md`](../translation/v2/README.md) (segments in PO files, `msgmerge` after every sync, agent batches gated by `check.py`, rendered pages derived at build time). The git-diff hunk-splice pipeline (`update-translations.py`, `retranslation-prompt.md`, the passage-hash baselines) and its c6874ac-era hardening notes are in git history and in `PROJECT_HANDOFF_ARCHIVE.md`.
- Rewrites image paths (IBM URLs → local `static/`) and link paths (markdown + JSX `href`).
- `docs/index.mdx` preserved; everything else under `docs/` is regenerated each sync.
- **Dependency scan**: `analyze_notebook_imports()` injects `!pip install -q` cells into 46/260 notebooks missing packages (uses `!pip` not `%pip` to avoid "restart kernel" note). `--scan-deps` for report only.
- **Colab/Binder notebook copies**: `copy_notebook_with_rewrite()` injects prerequisites cell + commented `save_account()` template + Colab `cell_execution_strategy: "setup"`. Strips MDX frontmatter and applies `clean_notebook_markdown()` (removes JSX comments, heading anchors, `<Admonition>` → blockquote). `publish_notebooks_to_static()` copies ~1,650 notebooks to `static/notebooks/`.
- **Translated notebooks**: `generate_translated_notebook()` merges EN `.ipynb` skeleton with translated `.mdx` text (code cells unchanged). Uses code blocks as alignment anchors. `--generate-locale-notebooks --locale XX`.
- **Custom Hello World**: `hello-world.ipynb` from fork root imported as first tutorial with custom `OpenInLabBanner`.
- **Banner injection guard**: `OpenInLabBanner` only injected when notebook has ≥1 non-empty code cell. 86/261 notebook-derived pages are code-free (Basics QI, Foundations of QEC) → no banner.
- **Tutorial survey section**: appends clarifying note below IBM's survey link pointing readers to our [GitHub Issues](https://github.com/JanLahmann/doQumentation/issues) for site/translation/execution feedback.

### Image asset placement (notebook output PNGs)
- Single canonical location: `static/img/<section>/<stem-slug>/output_N.png`. Served at absolute `/img/<section>/<stem-slug>/output_N.png`.
  - `<section>` = relative path from `docs/` to MDX parent (`workshop`, `qiskit-addons/cutting`, …).
  - `<stem-slug>` = lowercased notebook stem with non-alphanum → `-`.
- All MDX (EN + 17 i18n locales) reference the same files via absolute paths — no per-locale duplication. New locale = zero PNG copies.
- Migration: 2026-05-06 (PR #34, branch `feat/dedupe-output-images`). Saved ~12 MB / 1,800 relative refs. (One-shot script `scripts/migrate_output_imgs.py` deleted 2026-06-04 after the migration completed; in git history.)
- `convert_notebook()` enforces this for new notebooks; future syncs can't reintroduce the legacy layout.
- **Other image trees (untouched)**: `docs/qiskit-addons/images/`, `docs/qiskit-addons/_static/`, `static/img/logo.svg`, `static/img/doqumentation-social-card.png`.
- **CI guard**: `.github/workflows/lint-image-paths.yml` fails any PR introducing `](./_<stem>_imgs/...)` refs or `_*_imgs/` dirs under `docs/`/`i18n/`.
- For new hand-added images: `static/img/<section>/<descriptive-name>/...` with absolute paths.

### Code Execution (`src/components/ExecutableCode/index.tsx`)
- `ExecutableCode` wraps Python code blocks with Run/Back toggle. thebelab bootstraps once per page, shared kernel.
- Environment auto-detection: GitHub Pages → Binder, localhost/Docker → local, custom → user-configured.
- Cell feedback: amber (running) / green (done) / red (error) borders. Detects `ModuleNotFoundError` (clickable Install button), `NameError`, generic tracebacks. All errors include "Report this error" link with pre-filled GitHub issue. Cell completion uses `kernel.statusChanged` (debounced) + `waitForOutputStable()` MutationObserver — handles cells that cycle busy→idle→busy (matplotlib, optimizers). Output queries use `OUTPUT_SELECTOR` constant (`.jp-OutputArea`, not `.thebelab-output` — thebelab 0.4.0 uses JupyterLab's widget). Pip install uses `--user` flag and `site.addsitedir()` workaround for Binder/conda before auto-rerun.
- Execution mode indicator badge (links to Settings → Execution Mode) + injection toast.
- **PlayBox** ("Play it as a game"): at the end of pages whose topic a Fun with Quantum game plays out, links to that game on fun-with-quantum.org (UTM `utm_source=doqumentation&utm_medium=referral&utm_campaign=play-box`). Pages and games in `src/config/playGames.ts`; only games with a public `/play/` page, never the portal's `/preview/` pages. The coin game links to its own language version for de, ja, es, uk, it, fr; other games carry an "in English" label on translated sites. Mounted in `src/theme/DocItem/Footer`.
- **OpenInLabBanner**: "JupyterLab | Colab" — two buttons, all environments. Lab is session-managed via `ensureBinderSession()` on GitHub Pages, direct on CE/local. Only shown on pages with executable code cells. Lab uses named target `binder-lab` for tab reuse.
- **Run All**: sequential, auto-skips `save_account()` when credentials/simulator active. Pause / Continue / Stop. Aborts on Back/Restart/Clear/navigation.
- **Restart Kernel** / **Clear Session** buttons (visible when kernel ready). Restart re-injects credentials/simulator setup; Clear resets to static view.
- **Binder startup cancel + slow detection**: per-phase timeouts (connecting 1m → building 12m) trigger red warning suggesting alternative backends.
- **Interception transparency**: all kernel modifications print `[doQumentation]` messages. Exported notebooks include setup notice cell. "What's modified?" link on banner. `/about/code-modifications` page lists every transform.
- **FeedbackWidget** (`src/components/FeedbackWidget/`): thumbs up/down, Umami-tracked. Mounted by unified DocItem footer on `tutorials/` + `learning/`. Legacy `<TutorialFeedback />` wrapper returns null; ~240 MDX files still import it as a no-op.
- **TranslationFeedback banner** (`src/components/TranslationFeedback/`): non-EN pages, good/ok/poor → Umami. Session-dismissible.
- **"View in English" link**: top of locale dropdown on non-EN pages.
- **save_account() protection**: dynamic blue "Skip this cell" banners (`annotateSaveAccountCells()`) when credentials/simulator active. Run All filters cells with `.thebelab-cell__skip-hint`.
- **Full i18n**: all toolbar buttons / status / legend wrapped with `translate()`/`<Translate>`.

### IBM Quantum Integration (`src/config/jupyter.ts`)
- **Credentials** — API token + CRN, auto-expiry 1/3/7 days (default 1). Auto-injected at kernel start. Embedded execution only. Shared across locale subdomains via cookies.
- **Execution Mode** (`doqumentation_execution_mode`, `'aer' | 'fake' | 'credentials' | 'none'`) — single radio replaces old simulator-toggle + conflict-resolution model. `getExecutionMode()` is source of truth; `getSimulatorMode()` / `getSimulatorBackend()` derive. Lazy migration maps old keys → new on first read. `injectKernelSetup()` switches on the mode. **Exempt pages** (`SIMULATOR_EXEMPT_PAGES`): `tutorials/hello-world` etc. fall back simulator → credentials → none.
- **Simulator backend** — monkey-patches `QiskitRuntimeService` with a mock service (AerSimulator or FakeBackend). Discovery cached, 55-backend fallback list.
- **Plan type** — Open / Pay-as-you-go / Premium selector (`doqumentation_ibm_plan`). Open Plan patches `qiskit_ibm_runtime.Session` with a passthrough that returns `backend` directly. Per-cell amber banners on `Session(` cells via `annotateSessionCells()`. Reactive error hint links to Settings on "not authorized" failures.
- **Shared Binder session** — `ensureBinderSession()` manages a single Binder session for both Lab button and thebelab. Stored in `sessionStorage` (`dq-binder-session`), 8-min idle, kept alive on kernel busy/idle. Probes `/api/status` before reuse — dead/culled containers and environment-mismatched cached sessions trigger fresh build. Both use `doQumentation/notebooks` branch. Live build phases shown in both UIs. Cross-locale sessions domain-scoped (security). `openBinderLab()` opens blank tab synchronously (popup blocker workaround) then navigates when ready.
- **Colab URLs** — `getColabUrl(notebookPath, locale?)` via `/github/` scheme (Colab's `/url/` blocks non-GitHub via SSRF allowlist). EN → `doQumentation/blob/notebooks/`; translated → `doqumentation-{locale}/blob/gh-pages/notebooks/`. Path mapping in `mapBinderNotebookPath()`.

### IBM Cloud Code Engine (`Dockerfile.jupyter` → `jupyter-codeengine` target)
- **What** — serverless Jupyter container on user's IBM Cloud account. Drop-in Binder replacement, ~1s cold start (vs 10–25 min). Free tier ~14 hrs/month.
- **Architecture** — single-port (8080): nginx reverse proxy + Jupyter (8888) + SSE build server (9091), supervisord-managed. SSE server (`sse-build-server.py`) mimics mybinder.org `/build/` SSE so `ensureBinderSession()` works unchanged (3 phases instead of 7+). Public URL derived from `Host` + `X-Forwarded-Proto`. Cold start ~12s; `/health` returns 503 until Jupyter ready.
- **Deployed** — `jupyter.28mc794qh1og.eu-de.codeengine.appdomain.cloud` (eu-de), project `doQumentation`, app `jupyter`. Min 0 / max 1. Default 1 vCPU / 2 GB. Token 32+ chars. Sizing: 8 vCPU/16 GB handles 80 users (see `memory/project_workshop_mode.md`).
- **Naming convention** — Projects = environments: `doQumentation` (prod), `doQumentation-workshop-XX` (temp). Apps = instances: `jupyter` (single) or `jupyter-XX` (multi). `instance_count=1` → no suffix; >1 → auto-numbered. All 6 CE workflows have configurable `project` + `app_name`.
- **Scale-to-zero** — works in fresh projects; old `ce-doqumentation-01` had stale Knative/Istio state. Nginx kept: `keepalive_timeout 0`, WS timeouts 7200s. **CE monitor workflow** (`ce-monitor.yml`): every 2h checks running/oversized; daily 06:00 UTC summary. **CE list** (`ce-list.yml`): on-demand inventory.
- **Image** — `ghcr.io/janlahmann/doqumentation-codeengine:latest`, built by `codeengine-image.yml` using `Dockerfile.jupyter --target jupyter-codeengine`. Base `ghcr.io/qubins/images:2.5-xl` (tag, not digest: QuBins prunes untagged digests after 3 days; Python 3.13; since #958, 2026-10-02 — the same image Binder runs). Security pins (`jupyter-requirements-security.txt`) installed `--upgrade` in `jupyter-base` so both targets inherit; a build-time import check fails the image if the Qiskit stack does not load. `linux/amd64` only. Trivy scan (HIGH/CRITICAL fail; `.trivyignore` for unfixable). Auto-deploy to CE after push (needs `IBM_CLOUD_API_KEY` secret).
- **Security** — token (32+ chars), CORS validation (`CORS_ORIGIN`, default `https://doqumentation.org`), XSRF disabled (thebelab 0.4.0 limit), nginx rate limiting (except `/lab` — token suffices), HSTS/CSP/nosniff.
- **User flow** — `/jupyter-settings#code-engine`. Single Code Engine URL field auto-detects: single URL → personal, comma-separated → workshop pool, base64 `{"pool":[...]}` → workshop pool. Token shared. Workshop pool gives sticky session per tab. Base64 config (no token) safe in public repos.
  - `#workshop=BASE64` URL fragment removed for security (token in browser history).
- **Storage** — `doqumentation_ce_url`, `doqumentation_ce_token`, `doqumentation_ce_saved_at`.
- **Files** — `Dockerfile.jupyter`, `binder/sse-build-server.py`, `binder/nginx-codeengine.conf`, `binder/codeengine-entrypoint.sh`, `binder/jupyter-requirements-security.txt`, `.github/workflows/codeengine-image.yml`.

### User Preferences
All storage in `src/config/preferences.ts` and `src/config/jupyter.ts`, backed by `src/config/storage.ts`. **Cross-subdomain**: on `*.doqumentation.org` all 28 keys dual-written to cookies (`Domain=.doqumentation.org`) + localStorage. Values >3.8KB auto-chunked. Localhost/Docker = pure localStorage. One-time migration on first load (`pageTracker.ts`). Cross-component reactivity via `dq:page-visited`, `dq:bookmarks-changed`, `dq:display-prefs-changed`.

- **Learning progress** — auto-tracks visits. Sidebar indicators: ✓ visited / ▶ executed / `</>` notebook (swizzled `DocSidebarItem`). Category badges. Resume card on homepage. Granular clearing.
- **Bookmarks** — ☆/★ in swizzled `EditThisPage`. Homepage widget. Max 50.
- **Display prefs** — code font size (10–22), hide pre-computed outputs during live exec, warning suppression toggle.
- **Onboarding** — contextual tip bar for first 3 visits.
- **Recent pages** — last 10, top 5 on homepage.
- **Sidebar collapse** — MutationObserver persists state.

| Key | Feature |
|-----|---------|
| `dq-visited-pages` | Learning progress (JSON set) |
| `dq-executed-pages` | Learning progress (JSON set) |
| `dq-last-page` | Resume reading (JSON `{path,title,ts}`) |
| `dq-binder-hint-dismissed` | Binder hint |
| `dq-onboarding-completed` | Onboarding |
| `dq-onboarding-visit-count` | Onboarding (0–3) |
| `dq-bookmarks` | Bookmarks (JSON, ≤50) |
| `dq-code-font-size` | Display (10–22) |
| `dq-hide-static-outputs` | Display |
| `doqumentation_suppress_warnings` | Warning suppression (default true) |
| `dq-sidebar-collapsed` | Sidebar collapse (JSON) |
| `dq-recent-pages` | Recent (JSON, ≤10) |
| `doqumentation_ibm_plan` | IBM Quantum plan (open/payg/premium) |

### MDX Components

| IBM Component | Solution |
|---|---|
| `<Admonition>` | `@theme/Admonition` (NOT `:::` — breaks in `<details>`) |
| `<Tabs>` / `<TabItem>` | Native Docusaurus |
| Math `$...$` `$$...$$` | KaTeX plugin |
| `<IBMVideo>` | YouTube-first (32 mapped IDs) + IBM fallback |
| `<Card>`, `<CardGroup>`, `<Image>`, `<Accordion>`, `<AccordionItem>` | Component stubs |

### Unified DocItem footer (dates + feedback)

Built by swizzled `src/theme/DocItem/Footer/index.tsx`. Two zones:

**Zone 1 — page-dates** (top, faint border above):
- `Source: IBM Quantum docs — updated <date>` (link when path maps; absent on doQ-original).
- EN: `This page on doQumentation — updated <date>`.
- Translated: `English version on doQumentation — updated <date>` + `This translation based on the English version of <date>` (italic; "approx." when `en_base_source: "promoted-fallback"` or `"clamped"`).

**Zone 2 — feedback panel** (two-column grid):

| Left | Right |
|------|-------|
| `Was doQumentation helpful here?` 👍 👎 | `[Site or translation issue?]` (primary) |
| `[☆ Bookmark]` | *Content issue? Edit on IBM Quantum docs* (secondary) |

👍/👎 gated to `tutorials/` + `learning/`. Bookmark always shows. doQ-original pages (`hello-world.mdx`, `workshop/*`, `about/*`) point content-edit to our repo. Stacks vertically <640px.

**Date semantics — important.** All dates are *upstream content dates*, not local mtimes, so freshness `upstream ≥ EN ≥ translation` always holds:
- `upstream_date` = latest commit date in `Qiskit/documentation`. Refreshed daily.
- `en_date` = upstream commit date for the version of the upstream file *currently in our submodule*. NOT `git log` of local MDX. Computed by hashing on-disk upstream file and walking `ibm/main` history (`_content_authored_date`, binary-safe via `text=False`).
- `en_base_commit_date` = EN-side commit date the translation was based on. Clamped at render to ≤ `en_date` so a translation can't appear newer than its source (`page-dates` plugin tags clamped values).

Data flow:
- `sync-content.py --meta-only` writes `src/config/upstreamFileMeta.json` (upstream_date, upstream_sha, en_date). Requires `ibm/main` fetched in `upstream-docs/` — JanLahmann fork flattens per-file dates, so we need real IBM history. `_ensure_ibm_history()` adds+fetches the `ibm` remote.
- ~~`en_base_commit_date` per locale × path lives in `translation/status.json`.~~ (retired 2026-09-10; the footer shows the English page date) It was recorded by `promote-drafts.py`, deleted 2026-09-06 with the v1 pipeline; **nothing in v2 writes it yet**, so every value dates from the last v1 promotion even though all 17 locales have since been re-rendered against upstream `723fc910` (see the v2 entry under Active TODO).
- A one-shot backfill (`backfill-en-base-date.py`, deleted 2026-06-04 — in git history) filled 4,964/7,342 `en_base_commit_date` entries with hash-verified dates; 2,170 fell back to promoted date with `en_base_source: "promoted-fallback"`. The field was auto-populated at promotion time until v2 replaced promotion.
- `plugins/page-dates/index.js` exposes per-locale page-date map via `globalData["page-dates"]`. Clamps `translationBaseDate` ≤ `enDate`.
- `Footer/index.tsx` reads `useDoc().metadata.source` (strip `@site/docs/` AND `@site/i18n/<locale>/.../current/` prefixes), looks up globalData, formats via `Intl.DateTimeFormat(locale)`. No `<OriginalFooter>` — built from swizzled `<EditThisPage>` + `<FeedbackWidget>` + `<BookmarkButton>`.
- `EditThisPage/index.tsx` produces only Zone 2 right-column links. `editUrlToRelPath()` extracts doc key; page-dates manifest decides IBM-upstream → `Qiskit/documentation/edit/main/<upstream_path>` vs doQ-original → our repo. "Site or translation issue?" always points to `JanLahmann/doQumentation/issues/new` with prefilled body.
- IBM-source URL mapping: `src/lib/originalUrl.ts`.

**Refresh**: `.github/workflows/refresh-page-dates.yml` daily at 07:00 UTC, calls `sync-content.py --meta-only`, commits if changed, push triggers `deploy.yml`.

**⚠ Shallow-clone guard (PR #164, do not remove).** `write_page_dates_manifest()` requires FULL upstream history — it hashes each on-disk file and walks `git log -- <file>` to find the authoring commit. A shallow upstream clone (the content sync does `git clone --depth 1`) has only the tip commit, so every file's dates collapse to that tip (a tree-wide dependency/CI commit) → identical, too-new dates for the whole site. So `write_page_dates_manifest()` now SKIPS (preserving the committed manifest) when it detects a shallow clone (`.git/shallow` or ≤1 reachable commit). Only `refresh-page-dates.yml` (checks out `fetch-depth: 0`) regenerates this file; content-sync deploys must not. Memory: `project_page_dates_shallow_clone`.

### Docker & Authentication
- **One Qiskit package set (since #958, 2026-10-02)**: Binder, `:jupyter` and Code Engine all run the QuBins image (`ghcr.io/qubins/images:<X.Y>-xl`, package set in QuBins `versions/<X.Y>-xl/requirements.txt`, derived from upstream nb-tester). `binder/jupyter-requirements*.txt` (except `-security`), `binder/Dockerfile`, `sync-deps.py`/`sync-deps.yml` were removed. Missing packages are fixed in QuBins, not here. `check-qiskit-lockstep.py` keeps the `Dockerfile.jupyter` FROM tag equal to `DEFAULT_QISKIT_TAG`. Known gaps: `mthree` (no cp313 wheels; 1 tutorial), `physics-tenpy` on arm64 (2 MPF pages), runtime 0.47 vs upstream 0.49.
- `Dockerfile.jupyter` — multi-stage with shared `jupyter-base` + targets `jupyter-local` (~3 GB, also serves the static site via nginx) and `jupyter-codeengine` (~3 GB). (A standalone static-only `Dockerfile.web` was removed 2026-06-04 — nothing built it; `jupyter-local` covers local site preview.)
- Multi-arch: `linux/amd64` full Qiskit; `linux/arm64` lacks `physics-tenpy` and `gem-suite` (no aarch64 wheels; QuBins applies the markers).
- **Jupyter auth**: nginx injects `Authorization` server-side. Browser never sees token. `docker-entrypoint.sh` generates random token (or accepts `JUPYTER_TOKEN` env). Runs as non-root `jovyan`.

### CI/CD
- **`deploy.yml`** — sync → build → GH Pages (EN). Force-pushes EN notebooks to the `notebooks` branch (no Binder config any more: Binder runs the QuBins image).
- **`deploy-locales.yml`** — matrix per locale. `fail-fast: false`, `if: always()` on consolidation — one locale failure doesn't block others.
- **`docker.yml`** — multi-arch → ghcr.io (EN only, `--locale en`). `Dockerfile.jupyter --target jupyter-local`. Push trigger disabled — `workflow_dispatch` only.
- **`sync-deps.yml`** — removed 2026-10-02 (#958): the package set comes from the QuBins base image. `jupyter-requirements-security.txt` stays manual (CVE floors, Trivy-enforced for CE).
- **`check-translations.yml`** — daily: renders the 17 main locales from their PO files, lints them, updates `STATUS.md` + `CONTRIBUTING-NOW.md`, then reports fuzzy/untranslated PO entries per locale (`translation/v2/update.py`) as the `translation-freshness` issue.
- **`refresh-page-dates.yml`** — daily 07:00 UTC, `sync-content.py --meta-only`; its commit says `[skip ci]`.
- **`main` is protected by a ruleset** (`.github/rulesets/main.json`, 2026-09-30): no deletion or force-push; changes through PRs (0 approvals, merge commits only); required checks `typecheck-and-build` (ci.yml) and `locales-ok` (build-locales-pr.yml). Bypass: repository admins and deploy keys. Auto-merge is on — open PRs with it.
- **Bot pushes to main** (the two jobs above) go through `.github/actions/push-main`: the `MAIN_DEPLOY_KEY` secret (a write deploy key, a ruleset bypass actor), a rebase onto the current main in a separate worktree, three attempts. `GITHUB_TOKEN` is not a bypass actor and cannot push to main.
- **`build-locales-pr.yml`** runs on every PR (no paths filter): `pick-locales` builds only the locales a PR touches (all 17 for docs/src/pipeline changes), and `locales-ok` is the one required check it contributes — it passes when builds succeed or are skipped.
- **Weekly English sync** — `sync-upstream.yml` (Mon 06:00 UTC) opens "sync: upstream content" (English only, no CI: never merge it alone). `sync-plan.yml` then runs `translation/v2/sync.py prepare` without any API key, comments the per-locale plan on that PR, @-mentions and assigns the repository owner. The model step runs in Claude Code: `/weekly-sync` (`.claude/commands/weekly-sync.md`) fills, gates, commits and opens the PR that supersedes the bot's.
- **`binder.yml`** — daily cache-warming for 3 federation members (2i2c, BIDS, GESIS) + on push to `notebooks` + `workflow_dispatch`.
- **Workshop lifecycle** — `workshop-start.yml` (resize + token + warm, ~2 min, `instance_count` for multi-pod), `workshop-monitor.yml` (continuous `/stats` polling + sparklines + cost estimate, 30m–6h, `workflow_call`-able), `workshop-close.yml` (capture stats, optional cancel monitor, resize down, rotate token).
- **`ce-monitor.yml`** — every 2h alerts on running/oversized; daily 06:00 UTC full summary.
- **GH Actions self-service** — `stress-test.yml`, `resize-pod.yml`, smarter deploy in `codeengine-image.yml` (preserves pod size on push).

### Other
- **Homepage** — Beta notice (session-dismissible), hero + stats, Getting Started cards, simulator callout, code execution. No sidebar/TOC.
- **Sidebar** — Home → Tutorials/Guides/Courses/Modules. API Reference + Settings in navbar. Single unified indicator per item, 5 states. Notebook detection via `customProps.notebook` in sidebar JSON. Category badges DOM-injected (different strategies for href vs. non-href categories). `useLayoutEffect` re-injects after re-renders. Long titles truncate with ellipsis.
- **Features page** — `/features`, 31 cards / 6 sections.
- **Search** — `@easyops-cn/docusaurus-search-local` (client-side, hashed index).
- **Settings** (`/jupyter-settings`) — credentials, simulator, display prefs, progress, bookmarks, custom server. Full-width card.
- **Navbar** — always dark `#161616`. Right-side icons: locale (globe), settings (gear), dark mode, GitHub. Locale dropdown filtered by `customFields.visibleLocales` (`['en','de','es']`); all 17 locales remain built.
- **Footer** — three columns: doQumentation / RasQberry / IBM Quantum & Qiskit. IBM disclaimer.
- **Legal** (`/legal`) — Impressum + Privacy Policy. DDG §5 + GDPR.
- **Admin** (`/admin`) — hidden, password-gated (SHA-256 of `ADMIN_PASSWORD`). Sensitive URLs AES-256-GCM encrypted at build time (`scripts/encrypt-for-admin.mjs`); plaintext never in source. Secrets `ADMIN_PASSWORD`, `UMAMI_SHARE_URL`. Excluded from `robots.txt`.
- **Breadcrumbs** — enabled via `docs.breadcrumbs: true`.
- **Analytics** — Umami Cloud (cookie-free, GDPR, no consent banner). `src/config/analytics.ts`. Page views are Umami's automatic ones (locale = hostname; no custom Pageview event). Custom events follow the Fun with Quantum family naming v2 (`<Site>: <what happened>`, see Fun-with-Quantum `family/EVENTS.md`), all mapped centrally in `analytics.ts` from the internal names passed to `trackEvent()`: `doQumentation: code run`, `doQumentation: run all` (`page`), `doQumentation: notebook launch` (`target` binder|colab, `notebook`, `page`), `doQumentation: notebook download` (`notebook`, `page`), `doQumentation: tutorial feedback` / `doQumentation: translation feedback` (`rating`, `page`), `doQumentation: outbound click`, the footer's `doQumentation: family footer click` (`to`; name built from the family manifest in `family-footer.ts`), and `doQumentation: play box click` (`game`, `page`, `locale`; data attributes in `PlayBox`). Every JS event also carries `locale`. Auto-disabled on localhost/Docker.
  - **Outbound link tracking** (`src/clientModules/outboundTracker.ts`): single capture-phase listener (mousedown + auxclick — middle/cmd-click). Skips same-host + `*.doqumentation.org`. One event (`doQumentation: outbound click`) for every host. Categories: `quantum-platform`, `quantum-docs`, `quantum-learning`, `ibm-cloud`, `ibm-marketing`, `ibm-video`, `ibm-other`, `github`, `external-other`. Path-aware (`quantum.cloud.ibm.com/docs/*` → `quantum-docs`, etc.). Properties: `category`, `host`, `path`, `url`, `from`, `locale`.
- **Styling** — Carbon Design (IBM Plex, `#0f62fe`).
- **SEO & social** — OG + Twitter Card, JSON-LD (Organization/WebPage/SoftwareApplication), AI-indexing robots meta, preconnect hints, social card 1200×630 (`static/img/doqumentation-social-card.png`, #1052), apple-touch-icon, `/favicon.ico`.
- **Keyboard accessibility** — `focus-visible` outlines; light blue variant on dark navbar.

---

## Project Structure

```
doQumentation/
├── .github/workflows/          # deploy, deploy-locales, docker, sync-deps, check-translations, binder, workshop-{start,monitor,close}, ce-{monitor,list}, codeengine-image, refresh-page-dates, stress-test, resize-pod
├── upstream-docs/              # Submodule → Qiskit/documentation (CC BY-SA 4.0)
├── upstream-addons/            # Submodules → 7 Qiskit addon repos (Apache 2.0)
├── binder/                     # Jupyter requirements (cross-platform + amd64-only) + nginx/SSE/entrypoint for CE
├── docs/                       # Content (regenerated by sync-content.py, but committed for per-file history + PR review)
├── notebooks/                  # Original .ipynb for JupyterLab (generated, gitignored)
├── src/
│   ├── clientModules/          # pageTracker, displayPrefs, onboarding, outboundTracker
│   ├── components/             # ExecutableCode, ResumeCard, RecentPages, BookmarksList, OpenInLabBanner, BetaNotice, PlayBox, FeedbackWidget, BookmarkButton, TranslationFeedback, TutorialFeedback (no-op), CourseComponents, GuideComponents, InfoIcon
│   ├── config/                 # storage.ts, jupyter.ts, preferences.ts, contentMeta.ts (generated)
│   ├── css/custom.css          # All styling
│   ├── pages/                  # features.tsx, jupyter-settings.tsx, admin/, workshop-setup.mdx
│   └── theme/                  # Swizzled: Root, CodeBlock, DocItem/Footer, EditThisPage, DocSidebarItem/{Category,Link}, Navbar/MobileSidebar/Header, NavbarItem/LocaleDropdownNavbarItem, MDXComponents
├── i18n/                       # Translations (see Multi-Language section)
├── local-content/              # In-repo course overlay (e.g. use-a-qc-today). Merged into upstream-docs/learning/courses/ at sync time.
├── scripts/                    # sync-content.py, sync-deps.py, docker-entrypoint.sh, setup-pi.sh, encrypt-for-admin.mjs, workshop-stress-test.py, notebook-sweep/
├── translation/                # STATUS.md (generated), *-prompt.md, v2/ (PO pipeline: extract, update, translate, render, check, bootstrap, mdxcheck), scripts/{validate,lint,review,review-prefilter,sample-deep-review,translation-status,contributing-status,get-register-fails,check-*,fix-glossary-leaks,make-*-run}
├── static/                     # logo.svg (favicon), CNAME, robots.txt, img/<section>/<stem-slug>/output_N.png
├── Dockerfile.jupyter          # Multi-stage: jupyter-local (also serves static site) + jupyter-codeengine
├── docker-compose.yml          # jupyter profile (jupyter-local target)
├── nginx.conf                  # SPA + Jupyter proxy
├── .generated/                 # sync-content.py output kept out of repo root: sidebar-*.json (gitignored, #189)
├── docusaurus.config.ts
├── sidebars.ts                 # require()s ./.generated/sidebar-*.json with try/catch fallback
└── README.md
```

**Generated but tracked:** `docs/tutorials/`, `docs/guides/`, `docs/learning/`, `docs/qiskit-addons/` — committed so each upstream sync is a reviewable diff and `git log` returns real per-file history.

**Generated and gitignored:** `notebooks/`, `static/docs/`, `static/learning/images/`, `.generated/sidebar-*.json` (moved out of repo root in #189; `sidebars.ts` falls back to empty/autogenerated if absent so a fresh clone builds before first sync), `translation/workfiles/` (per-locale refresh workfiles; moved off `/tmp` in #211 because the OS reaps it mid-run).

---

## Development

```bash
npm install                                       # Install deps
npm start                                         # Dev server (hot reload)
npm run build                                     # Production (NODE_OPTIONS="--max-old-space-size=8192")
python scripts/sync-content.py                    # Sync all content from upstream
python scripts/sync-content.py --sample-only      # Sample only
python scripts/sync-content.py --generate-locale-notebooks --locale de
```

**Docker:**
```bash
podman compose --profile jupyter up   # Full stack → :8080 (site) + :8888 (JupyterLab)
```

**Deps:** Docusaurus 3.x, React 18, remark-math + rehype-katex, thebelab 0.4.x (CDN), Node.js 22+ (CI and Docker: 24, from `.nvmrc`), Python 3.9+.

---

## Gotchas

- **thebelab CDN pin** — `thebelab@0.4.0`. Versions jump 0.4.0 → 0.5.0.
- **sync-content.py overwrites docs/** — only `docs/index.mdx` preserved. Edit transforms in the script.
- **Admonition JSX** — don't convert `<Admonition>` to `:::` — breaks inside `<details>`.
- **Build memory** — ~380 pages → `NODE_OPTIONS="--max-old-space-size=8192"`.
- **thebelab config** — pass options to `bootstrap(options)`. Do NOT use `<script type="text/x-thebe-config">`.
- **Binder cache** — keyed to commit hash. Site uses `mybinder.org` federation endpoint, not specific member.
- **JSX href** — Card components use `href="/docs/..."`. `MDX_TRANSFORMS` rewrites both markdown and JSX.
- **Kernel busy/idle** — thebelab 0.4.0 only emits lifecycle events; subscribe to `kernel.statusChanged` from `@jupyterlab/services`.
- **`_tag_untagged_code_blocks` + LaTeX** — regex can match across output boundaries. Guards: skip if `$$` in content, exclude `$$` from `$` shell heuristic.
- **Sidebar items persist** across SPA navigation — use custom events, not just mount-time checks.

---

## Multi-Language Infrastructure

Each language gets its own subdomain via satellite GitHub repos. Wildcard DNS CNAME `*` → `janlahmann.github.io` at IONOS covers all subdomains.

| Locale | URL | Pages | Status |
|---|---|---|---|
| All 17 main: DE / ES / FR / UK / JA / IT / PT / TL / AR / HE / MS / ID / TH / KO / PL / RO / CS | `XX.doqumentation.org` | **428/428 (100%), 0 stale** | Live (AR/HE = RTL). Synced to upstream 47abf7714 (Jun 2026). |

*(Volatile counts live in `translation/STATUS.md` / `translation-status.py --all`; the table is the durable shape, not the live number.)*

**Potential future:** Turkish (TR).

- **Config**: `docusaurus.config.ts` — `locales: ['en','de','es','fr','it','pt','ja','tl','ar','he','ms','id','th','ko','pl','ro','uk','cs']` (the 9 German dialect locales were removed 2026-09-06), per-locale `url` in `localeConfigs`, `DQ_LOCALE_URL` env var. hreflang tags auto-generated.
- **RTL**: AR, HE have `direction: 'rtl'`. CSS uses logical properties (`border-inline-start`, `margin-inline-start`, `inset-inline-end`). Noto Sans Arabic/Hebrew via Google Fonts. KaTeX forced LTR (`direction: ltr` on `.katex`, `.katex-display`).
- **CI**: `deploy.yml` builds EN. `deploy-locales.yml` matrix builds the 17 non-English locales separately, pushes to satellite repos via SSH deploy keys (`DEPLOY_KEY_{XX_UPPER}`).
- **Satellite repos**: `JanLahmann/doQumentation-{de,es,uk,…}` — each has `main` (README/LICENSE/LICENSE-DOCS/NOTICE) and `gh-pages` (build output). Setup: `.claude/scripts/setup-satellite-repo.sh`.
- **German dialects**: the 9 dialect locales were removed on 2026-09-06 (i18n trees, config, CI matrix, hreflang map, UI separator, script lists). Their satellite repos and subdomains are the owner's to retire.
- **UI i18n** (`code.json`): all React strings via `<Translate>`/`translate()`. ~308 keys per locale (~92 theme + ~216 custom). New language: `npm run write-translations -- --locale {XX}` auto-generates with EN defaults; technical terms (Qiskit, Binder, AerSimulator) and code stay in English. Preserve placeholders `{binder}`, `{saveAccount}`, `{url}`, `{pipCode}`, `{issueLink}`, `{mode}`.
- **Fallback**: the build workflows render the 17 main locales from their PO files (`translation/v2/render.py`, po4a via `.github/actions/setup-po4a`), then `populate-locale` fills every page without a PO — and every page of the 9 dialects — with EN + "not yet translated" banner. Rendered pages are not in git.
- **Translation freshness**: a property of PO entries since v2 — `translation/v2/update.py --locale XX` reports fuzzy (English changed) and untranslated segments; the daily `check-translations.yml` runs it for all 17 locales and opens an issue. Rendered pages still embed `{/* doqumentation-source-hash: XXXX */}` so `translation-status.py` and the review scripts can tell a translation from a fallback.
- **Review pipeline** — a translation lives in `i18n/{locale}/po/` and changes only through `translation/v2/translate.py --apply`; the pages under `i18n/{locale}/docusaurus-plugin-content-docs/current/` are derived (render first: `python3 translation/v2/render.py --locale XX`), then validate → lint → review run on the rendered pages. Never fix a rendered page in place — the next render overwrites it. Status in `translation/status.json` (status, validation, source hash, dates, failures); its provenance and review fields are read but no longer written by the pipeline (see the v2 entry under Active TODO). Scripts default to `i18n/` without `--dir`. *(The drafts → promote staging flow, `promote-drafts.py` and the hunk-splice refresh were removed 2026-09-06.)*
  - **Status & dashboard**: `translation-status.py` (`--locale` / `--backlog` / `--validate` / `--markdown`/`--json` / `--update-contributing` / `--write-status` / `--all`). Daily CI auto-updates `translation/STATUS.md`.
  - **3-step QA**: (1) `validate-translation.py` — 15 binary checks (line count, code blocks byte-identical, LaTeX, headings, anchors, image paths, frontmatter, JSX, URLs, paragraph inflation; locale thresholds `de=3.0x`, `fr/es/it/pt=2.5x`, default 2.2x; `MIN_TR_WORDS_FOR_INFLATION=250`). (2) `lint-translation.py` — MDX syntax (duplicate anchors, garbled XML, mid-line headings, unmatched fences, missing imports, unescaped JSX quotes). (3) `review-translations.py` — linguistic review (register, word salad, verbosity, accuracy) with `--record-review`. Review prompt: `translation/review-prompt.md`. **Lesson:** Haiku unreliable for review (~33% miss rate, fabricates "word salad"). Always Sonnet, 5 files/chunk.
  - **Sync & update**: `translation/v2/` (`extract.py`, `update.py`, `translate.py --sweep/--prepare/--apply`, `render.py`, `check.py`, `mdxcheck.mjs`); the file-splicing `sync-translations.py` / `update-translations.py` were deleted 2026-09-06.
  - **Orchestration** (since 2026-09-10): `sample-deep-review.py` draws the round from the PO files (eligibility = rendered, not a stub, no fuzzy/empty entry, no `X-Doq-Review-Opus` header yet); `review-translations.py --record-opus` writes the verdict into each reviewed page's PO header at PR time; `--progress` reports per locale. The v1 Tier-3 Haiku orchestration (`--auto-check`, `--next-chunk`, `--record-review`, `review-prefilter.py`, `review-build-batches.py`, `get-register-fails.py`) and its docs were deleted the same day; `status.json` is frozen and unread by the review path.
- **Register**: informal/familiar (du / tu / tú / ти — not Sie/vous/usted/Ви). Targeted rewrite: `translation/register-fix-prompt.md`. Helper: `get-register-fails.py`.
- **Heading anchors**: every heading carries `{#english-anchor}` in the PO msgid (v2 pre-rule 1), so the translator keeps it and `check.py` verifies it; cross-page links work in every locale.
- **Contributor guide**: [`CONTRIBUTING-TRANSLATIONS.md`](../CONTRIBUTING-TRANSLATIONS.md). Two Claude Code prompts: `translation/translation-prompt.md` (CLI) and `translation/translation-prompt-web.md` (web, 20-file sessions). Both Sonnet, 3 parallel.
- **Build**: ~320 MB per single-locale build. Each fits GitHub Pages 1 GB independently.
- **Attribution**: `NOTICE` in main + all satellite repos credits IBM/Qiskit and documents dual-license. `LICENSE` (Apache 2.0) + `LICENSE-DOCS` (CC BY-SA 4.0) clean templates so Licensee detection works.

### How to add a new language

1. **UI strings (4 files)** — `npm run write-translations -- --locale {XX}` then translate `"message"` values:
   - `i18n/{XX}/code.json` (~308: theme + custom `features.*`/`settings.*`/`executable.*`/`bookmark.*`/`bookmarksList.*`/`betaNotice.*`/`sidebar.*`/`navbar.mobile.*`)
   - `i18n/{XX}/docusaurus-plugin-content-docs/current.json` (~60 sidebar labels)
   - `i18n/{XX}/docusaurus-theme-classic/navbar.json`
   - `i18n/{XX}/docusaurus-theme-classic/footer.json`

   Reference: `i18n/de/`.

2. **Banner template** — add `{XX}` to `BANNER_TEMPLATES` in `translation/scripts/translate-content.py`.

3. **Config** (`docusaurus.config.ts`) — add to `locales`, `localeConfigs` (`label`, `url: 'https://{XX}.doqumentation.org'`), search plugin `language` (skip if [`lunr-languages`](https://github.com/MihaiValentin/lunr-languages) doesn't support it — `uk`, `tl`, `th` are unsupported). Optional: add to `customFields.visibleLocales` to show in dropdown.

4. **CI matrix** (`deploy-locales.yml`):
   ```yaml
   - locale: {XX}
     repo: JanLahmann/doqumentation-{XX}
   ```

5. **Satellite repo + deploy infra** — automated via `.claude/scripts/setup-satellite-repo.sh`:
   ```bash
   gh repo create JanLahmann/doqumentation-{XX} --public --description "doQumentation – {Label} locale"
   ./.claude/scripts/setup-satellite-repo.sh {XX} "{Label}"           # main + gh-pages branches
   ssh-keygen -t ed25519 -C "deploy-doqumentation-{XX}" -f /tmp/deploy_key_{XX} -N ""
   gh repo deploy-key add /tmp/deploy_key_{XX}.pub --repo JanLahmann/doqumentation-{XX} --title "deploy-doqumentation-{XX}" --allow-write
   gh secret set DEPLOY_KEY_{XX_UPPER} --repo JanLahmann/doQumentation --body "$(cat /tmp/deploy_key_{XX})"
   rm /tmp/deploy_key_{XX} /tmp/deploy_key_{XX}.pub
   gh api repos/JanLahmann/doqumentation-{XX}/pages --method POST --field source='{"branch":"gh-pages","path":"/"}'
   gh api repos/JanLahmann/doqumentation-{XX}/pages --method PUT --field cname="{XX}.doqumentation.org" --field https_enforced=true
   ```
   Wildcard `*` CNAME at IONOS covers DNS automatically.

6. **Translate content**:
   ```bash
   # via Claude Code — see translation/translation-prompt.md
   Read translation/translation-prompt.md. Translate all untranslated pages to {LANGUAGE} ({XX}).
   # v2 (2026-09): bootstrap the empty locale, then run the sync procedure in translation/v2/README.md
   python3 translation/v2/bootstrap.py --locale {XX}
   python3 translation/v2/render.py --locale {XX}
   python3 translation/scripts/translate-content.py populate-locale --locale {XX}
   DQ_LOCALE_URL=https://{XX}.doqumentation.org npx docusaurus build --locale {XX}
   git add i18n/{XX}/po                                            # the PO files; rendered pages are derived
   ```

7. **Git tracking** — `code.json`, `navbar.json`, `footer.json`, `current.json` tracked normally. MDX translations gitignored, must `git add -f`.

---

## Open Items

### Active TODO

#### ⭐ Priority 1 (assigned to another dev)

- **Move repo from GH user-repo to a GH org** — currently `JanLahmann/doQumentation` (user repo). Migration plan drafted in `.claude/ORG_MIGRATION_PLAN.md`. Wide blast radius: repo URL in README, `docs/index.mdx`, this file, footer, `package.json`, `sync-content.py` clone URL, all CI workflows, Binder repo refs (`doQumentation/notebooks`), Colab `/github/` URLs, satellite-repo deploy keys, wildcard DNS CNAME, custom domain (doqumentation.org / IONOS), GitHub Pages config. Includes out-of-band GitHub ops (org creation, repo transfer, deploy-key re-issuance).

#### General

- **v2 translation pipeline — remaining migration work** (after PRs #487/#488, 2026-09-06; the pipeline itself is documented in [`translation/v2/README.md`](../translation/v2/README.md)). Everything below is a consequence of the same fact: a locale's translation is now its PO tree, the rendered pages are derived, and the v1 scripts that wrote `translation/status.json` are gone.
  - **~~`status.json` provenance is frozen~~ — RETIRED 2026-09-10: `translation/status.json` deleted.** Its last readers moved: the page-dates plugin shows the English page's own date (a v2 page is rendered from the current English, so that IS the base), the sync PR's freshness report points at the per-locale `update.py` worklist instead of a per-locale staleness table computed from frozen dates, `STATUS.md` is generated from the PO files (`translation-status.py`, rewritten), and lint/validate lost their `--record` modes. Original note follows.
  - **~~Review verdicts are not invalidated on retranslation~~ — DONE 2026-09-10: `translate.py --apply` withdraws a page's `X-Doq-Review-Opus` header (kept as `-Prior`) when a model retranslated an entry after an English change; carry-overs and review fixes leave it.** Original note: v1's `--finalize` set `review: STALE_REFRESH` on a re-stamped file. In v2 a fuzzy entry retranslated by `translate.py --apply` leaves the page's verdict in `status.json` and the PO header (`X-Doq-Review-Tier3` / `X-Doq-Review-Opus`) untouched. Needed: `translate.py --apply` marks the page stale (status.json + PO header) when at least one prose entry changed, and `review-translations.py --next-chunk` queues it.
  - **~~Port the in-place fix workflows to PO entries~~ — DONE 2026-09-10 by deletion.** `.claude/workflows/curate-and-fix-glossary.js`, `fix-consistency.js`, `fix-misleading-translations.js`, their bakers `make-{consistency,glossary,fix}-run.py` and `translation/scripts/fix-glossary-leaks.py` edited rendered pages, which are derived now; the PO replacements are `fix.py --fixes` (any review finding) and `fix.py --leaks` (the deterministic glossary pass, which now carries the v1 determiner list itself). `check-known-mistranslations.py --fix` and `fix-tutorialfeedback-import.py --apply` still exist but **refuse to write and exit 2** (`_common.refuse_rendered_page_write`); their read-only modes still report. For `fix-tutorialfeedback-import.py` the write was doubly wrong: the misplaced import comes from the English skeleton, so it belongs in `sync-content.py` / `docs/`, not in a locale page.
  - **House style settled 2026-09-08: Qiskit/Qubit/Gate/Circuit/Backend/Transpiler/Session/Sampler/Estimator/PUB/IBM Quantum/QPU stay English in prose.** The list now lives once, in `_common.KEEP_ENGLISH_TERMS`, and is interpolated into `translate.py`'s translator instructions and read by `sample-deep-review.py`, so the two cannot drift again — they had: the instructions said KEEP while the sampler counted every one as a leak and excluded the page, hiding **154 de / 92 he / 70 cs** pages from the deep review. Eligible pools after the fix: **de 35→189, he 38→130, cs 21→91**; es/fr stay at 6 (never leak-limited — their remainder is 55 sub-40-line stubs). A leak is now only what a locale's `translation/glossary/<loc>.json` records, minus the kept terms; every glossary's rules were exactly `gate`/`circuit` translations plus `qubit`/`circuit`/`gate` decapitalisations, so all 15 were cleared and `fix.py --leaks` is currently a deliberate no-op — it waits for a real curated glossary. **`CONTRIBUTING-NOW.md` is stale** until `contributing-status.py --write` runs with every locale rendered.
  - **`fuzzy` is a confirmation flag, and only the translate path may clear it.** `msgmerge` marks an entry fuzzy when the English changed, keeps the old translation and records the old English as `#| msgid`; po4a then renders **English** until the flag clears. Measured 2026-09-08: **644 such entries, 33–40 per locale**, every one with a real English change — so they are NOT clearable by a deterministic sweep. Only **62** pass `translate.mechanical_transfer` (punctuation/emphasis/attribute-only edits); the other **582 need a model**, i.e. a normal `update.py` → `translate.py --prepare` round per locale. `translate.apply` now infers `confirm_fuzzy` from the prefix: the translate path treats an unchanged string as confirmation (the agent was shown the entry), the **fix** path does not (its agents are told to copy unflagged entries back verbatim, so an unchanged string means "not looked at" and clearing the flag would publish a translation of the previous English). Regression-tested in `translation/v2/tests/test_v2.py`.
  - **~~Opus deep-review verdicts into the PO~~ — DONE 2026-09-10 as the page-level header `X-Doq-Review-Opus: <VERDICT> <date>`** (per-entry comments were not needed: eligibility is a page property). Written by `review-translations.py --record-opus` when a round ships; the 112 verdicts recorded in `status.json` after bootstrap and 79 from three never-banked August rounds (tl 59, ko 20) were imported once (`--import-status` + the review files). Only page reads (PASS/MINOR_ISSUES/FAIL) count; a repair round's FIXED records never mark a page reviewed. `status.json` keeps its frozen provenance fields for the page-dates plugin and `STATUS.md` only.
  - **Delta review (2026-09-10).** Every msgstr a model writes carries a dated stamp (`doq: fixed after review D`, `doq: translated after an English change D`); a page whose verdict stands but which has unverified stamped entries enters the review pool in *delta* mode (the sampler row carries `delta_entries`; `opus-deep-review.js` asks the reader to judge only those, with the page as context). `review-translations.py --record-opus` marks entries stamped before the verdict date as `· verified D`; a round's own same-day repairs stay pending for the next round. The 40-line stub cutoff is gone (default `--min-lines 1`). This is how repairs and sync retranslations get an Opus read; backlog at introduction: every entry repaired by the 2026-09-08/10 rounds and syncs. **Since 2026-09-30 only sync retranslations are unread:** re-reading all 174 pages whose last verdict was FAIL plus 69 more delta pages (rounds 2026093024/27/35) found 0 FAIL and minor notes on ~80%, the same as any full read, and 94% of the 26,951 unread entries were fix-wave output; `pending_since(e, include_fixes=True)` / `sample-deep-review.py --include-fixes` still counts fixes (used by `round.py verify` and the recorder). The delta pools went from 6,027 pages to 0.
  - **The 9 German dialects were removed on 2026-09-06** (they had stayed on v1 as tracked MDX until then); `translation/v2/po4a_io.py` `MAIN_LOCALES` is the list of locales.
  - **Untested path**: `translate.py --backend anthropic` has never run (no API key in the environment it was written in); the batch-file path via the `translate-locale` workflow is the one in use.
  - **Housekeeping**: close issue #36 (an older "Stale translations detected" issue; the daily workflow updates the newest open `translation-freshness` issue, #167, and now writes the per-locale `msgmerge` worklist instead of the passage-hash report). Watch the first few `deploy-locales.yml` runs on `main` after #488 — the first production renders from PO (run 863 was the first).
- **~~Rework PR #159 — 275 defective weak-5 files~~ — SUPERSEDED (May 31) by the per-locale polish PRs #171–#177.** Rather than rework #159's `landing/dev-weak5` branch wholesale, the equivalent defects were cleared *by locale* off `main`: every main locale (incl. ko/pl/cs/ro/th) is now at **0 structural FAILs** via #171–#177 (see Recently Resolved). **#159 (`landing/dev-weak5`) can be closed without merging** — its content is obsolete (its files would conflict with / regress the now-clean `main` versions; it was always marked DO-NOT-MERGE). The general rework path it described (per-locale `--auto-fix` → `--finalize` → agent hunk-splice → commit only `--finalize`-passing) is the method used in #171–#177 and remains the canonical recipe (`feedback_polish_backlog_workflow`).
- **Translation expansion** — **since 2026-09-06 (v2, PRs #487/#488):** all 17 main locales are translated per segment against upstream **723fc910** (25,388/25,388 PO entries each, 0 fuzzy, lint 0 errors, `mdxcheck` 0 failed); rendered pages are derived from `i18n/{locale}/po/` at build time and are no longer in git. Live counts: `translation/v2/update.py --locale XX` (entries) and `translation-status.py --all` (pages). The file-level figures that follow are the pre-v2 history: all 17 main locales at **100% (428/428), 0 structural-FAIL, 0 stale** (synced to **c6874ac**, 2026-06-20; the prior 47abf7714 state is superseded). The c6874ac weekly run refreshed ~117 stale files/locale across all 17 (PRs #288–304) and merged. Locale homepages also now carry the Qiskit Ecosystem badge + SEO `<head>`/`description` (PR #306). HE/TH/CS completed (the old "412/412, HE/TH 95%" is done). German dialects remain intentionally partial: KSH 46, NDS 43, GSW 42, SAX 39, BLN 36, AUT 34, SWG/BAD/BAR 31 (16–28 structural FAILs each, NOT being fixed — user decision 2026-05-31). Potential future: Turkish (TR). Run `translation-status.py --all` for live counts.
- **Linguistic review — ~100 files/locale PENDING after the c6874ac refresh.** The c6874ac sync refresh (2026-06-20) re-translated ~117 files/locale across all 17, of which ~100/locale had real prose changes (the rest code-only); `--finalize` auto-invalidated their review verdict to `STALE_REFRESH`. **These files passed structural + content VALIDATION but their newly-spliced/retranslated prose has had no linguistic read** — quality rests on the Sonnet splice + full-retranslate agents until reviewed. (Supersedes the prior "~35 files/locale after #191" note.) Re-queue with `review-translations.py --next-chunk` (Sonnet, 5/chunk; Haiku unreliable). **No longer automatic since v2 (2026-09-06)**: `update-translations.py --finalize`, which set `review: STALE_REFRESH` on every file it re-stamped, is deleted, and `translate.py --apply` does not touch a page's verdict when it retranslates fuzzy entries — see the v2 entry below. Render the locale before `--next-chunk`; the review scripts read the rendered pages. Older translator passes still owed: TL `workshop/03*`, AR `quantum-diagonalization-algorithms/`, KO `tutorials/transpilation-optimizations-with-sabre.mdx`. (Triage history: the May-7 linguistic-review pass — see `PROJECT_HANDOFF_ARCHIVE.md` "Resolved — May 2026" and git history; the dated `.claude/PHASE_4_LINGUISTIC_TRIAGE_2026-05-07.md` was deleted 2026-06-04.)
- **Bump QuBins tag in lockstep** — on a new Qiskit minor, move `DEFAULT_QISKIT_TAG` (`src/config/jupyter.ts`), the `Dockerfile.jupyter` FROM tag, `admin.tsx` and `binder-warmup.yml` together; `check-qiskit-lockstep.py` fails CI otherwise.
- **Open an issue at qiskit-community/mthree** — ask for cp313 (or abi3) wheels: 3.0.0 ships manylinux wheels only up to cp312, so the Python 3.13 QuBins image (Binder, `:jupyter`, CE) cannot install it without a C++ toolchain, and `tutorials/readout-error-mitigation-sampler` fails on `import mthree`. Once wheels exist, ask QuBins to add it (QuBins `versions/2.5-xl/requirements.txt` documents the exclusion).
- **~~Evaluate migrating `codeengine-image.yml` to a QuBins base image~~ — DONE 2026-10-02 (#958): `jupyter-base` is `FROM ghcr.io/qubins/images:2.5-xl`; QuBins has since added graphviz; `qiskit-ibm-transpiler` stays out because 0.18 does not import on Qiskit 2.5.** Original note: QuBins ([QuBins/qiskit-images](https://github.com/QuBins/qiskit-images), GHCR `ghcr.io/qubins/images:{version}-{small,xl}`) publishes maintained, versioned Qiskit Docker images — not just the mybinder stub branches. The CE workshop image is currently hand-built (base + pip-install the qiskit stack); a QuBins base could shrink build time and drop maintenance, and QuBins is already a validated environment twin (the notebook-sweep runs locally in `ghcr.io/qubins/images:2.3-xl`, confirmed matching `binder/jupyter-requirements.txt` pins). **Decide, don't assume**: need a real size + cold-start comparison (QuBins `:2.3-xl` is ~2.98 GB uncompressed vs our ~905 MB compressed CE image — ties into the [image-size-reduction](#) workstream). **Open gap**: QuBins `:2.3-xl` is **missing `qiskit-ibm-transpiler`** *and* `qiskit-ibm-ai-local-transpiler` (notebook-sweep finding F2 — installing the first alone still fails local mode) → migrating without layering both back regresses ai-transpiler notebooks. The sweep also found graphviz missing from the image (F1, ~14 nb) — if migrating CE off a hand-built image, fold these deps into the QuBins base or the migration regresses ~32 notebooks; see **`notebook-sweep-report.md`** for the full impacted set + action order. (Stale `ghcr.io/qubins/qiskit:...` → `ghcr.io/qubins/images` refs: FIXED 2026-05-17 in `jupyter.ts:237` + this file.) Full context: `memory/project_qubins_image_migration.md`, `memory/project_notebook_sweep.md`.
- **Re-run the full notebook sweep** — the 2026-05-17 sweep (`notebook-sweep-report.md`, harness `scripts/notebook-sweep/`) was deliberately scoped; a *full* follow-up run should close these gaps: (1) **after F1/F2 land in the QuBins image** — re-run to confirm the ~32 graphviz/transpiler notebooks actually recover on the real image (not just the Pass-B deps-patched one) and to surface whatever was masked behind them; (2) **on a bigger box** (≥16 GB, lower parallelism) so the ~9 Aer-OOM/timeout results resolve into real pass/fail instead of VM artifacts; (3) **after any QuBins image bump or upstream content sync** — this is the natural trigger, the sweep is the regression gate; (4) optionally **spot-check a few locale notebooks** to confirm the EN-twin assumption holds. Re-run: `python3 scripts/notebook-sweep/sweep.py`. Consider wiring the import-only subset (~30 s, no shim) into CI as a cheap guard once the systemic findings are cleared. Full context: `memory/project_notebook_sweep.md`.
- **~~Upstream sync strategy follow-ups~~ — settled 2026-09-10.** `sync-upstream.yml` runs weekly (Monday 06:00 UTC); its bot PR is a signal, not a merge (no CI on a workflow-token PR, and the English must not merge without the locales). `translation/v2/sync.py prepare --from sync/upstream-content` → fill → `status` → `finish` carries English + POT + all 17 PO trees on one branch with CI; the bot PR is closed as superseded. Two real syncs done this way (#534/#537: 723fc910 → 3f7a44d0). Original note:
- **Qiskit execution error hints** — surface inline hints for `IBMRuntimeError`/`QiskitBackendNotFoundError` (no IBM account → save-account), `ModuleNotFoundError` (run prerequisites), `QiskitError: 'AerSimulator'` (kernel restart after pip), kernel-dead messages, and `NameError` (run from top). Hook MutationObserver on cell output divs, match stderr/stdout against patterns, inject styled hint.
- **Plan-type disclaimer for paid users** — when Plan ≠ Open and `executionMode === 'credentials'`, show a yellow `<div className="alert alert--warning">` warning that credentials live in localStorage (plain text) and this site isn't recommended for paid-tier accounts. Below Plan dropdown in `src/pages/jupyter-settings.tsx`. Translate via existing `<Translate id="settings.ibm.paidPlanWarning">`.
- **Make kernel-side code injections transparent** — `injectKernelSetup()` silently runs Python before user cells (save_account guard, `_DQ_MockService`, `_DQ_JobModeSession`, warning suppression, save_account placeholder guard). Add expandable "Show injected setup code" panel — either next to "What's modified?" on `OpenInLabBanner` or on `/about/code-modifications`. Build `getInjectedSetupCode()` helper that concatenates `getSaveAccountCode()` + `getSimulatorPatchCode()` + `getOpenPlanPatchCode()` for the current execution mode + page (respecting `SIMULATOR_EXEMPT_PAGES`, plan type) and renders a collapsible code block.
- **Translate the mirrored addon docs (`docs/addons`, 96 pages) into the 17 locales** — added 2026-11-12, English only by Jan's decision ("English only for now. Add their translations to backlog"). IBM's addon documentation (11 addons, `/addons/<addon>/…`, one sidebar per addon) is mirrored by `process_addon_docs()` in `scripts/sync-content.py`; `translation/v2/english-only.json` keeps `addons/` out of extract/update/bootstrap/render and `translation-status.py`, and exempts the `addons*` sidebars from `check-sidebar-translations.js`. Size at upstream 19d644956: **3,242 translatable entries (88,650 words) per locale, ~55,100 entries for all 17** (dry `po4a_io.extract`, nothing written) — about twice a large weekly sync. To do it: remove both entries from `english-only.json`, run `translation/v2/sync.py prepare` (it then extracts the POTs and builds the worklists; the addon sidebar labels then need keys in every `current.json` — drop `"labels": True` in `generate_guides_sidebar` first if per-entry labels are too many to translate), fill, finish. The older `/qiskit-addons/` tutorials (from the addon repos, hidden sidebar) for OBP, PNA, SLC and SQD were removed the same day (`ADDONS_DOCUMENTED_BY_IBM`; their routes redirect to IBM's tutorials on the same problems); so were the MPF, AQC-Tensor and two cutting tutorials an IBM tutorial now covers (ADDON_SOURCES `skip`; redirected to those tutorials). Only `cutting/01_gate_cutting_to_reduce_circuit_width` and `cutting/04_automatic_cut_finding` stay, with a generated "not part of IBM Quantum's documentation, may be outdated" notice. The removed pages' 153 PO files (`i18n/*/po/qiskit-addons/{obp,pna,slc,sqd,mpf,aqc-tensor}/` and cutting `02_*`, `03_*`) and 9 POTs are orphaned until the next full `extract.py` / `update.py --locale X` run (`sync.py prepare`), which deletes them.
- **Qiskit Addons Phase 2 expansion** — Phase 1 shipped 11 tutorials; Phase 2 adds ~26 more across already-submoduled repos (+19 how-tos / explanations) plus 2 new submodules (opt-mapper, utils, +7) and mthree (1 notebook + deferred `.rst`). Phase 3 = `.rst` conversion (~20 files). Implementation pattern, repo inventory, and caveats (Binder image size, 418 new fallback MDX files, navbar-hidden status, all-Apache-2.0) in `PROJECT_HANDOFF_ARCHIVE.md`. Schema work: extend `ADDON_SOURCES` to `{"sections": {"tutorials": ..., "how-tos": ...}}`, refactor `process_addons()`, update `generate_addons_sidebar()` for nested categories.
- **~~Submodule pointer drift~~** — RESOLVED: the committed `upstream-docs` pointer is now `47abf7714` (via the #191 sync PR), in lockstep with `docs/` content and `contentMeta.ts`.
- **Multi-pod workshop end-to-end test** — `workshop-start.yml` supports `instance_count > 1` and generates base64 pool config. Settings page auto-detects. Frontend random-assignment never tested with real CE deploys. Required for >80-user workshops.
- **API key error after copy-paste** (Apr 14 user test) — valid token saved via copy-paste → `InvalidAccountError: Unable to retrieve instances`. Possible whitespace/newline or save_account protection interference.
- **Workshop setup guide update** — `/workshop-setup` references old project name `ce-doqumentation-01`, old sizing, old CLI. Update to current naming (project `doQumentation`, app `jupyter`), stress-test sizing data, current workflow names.
- **Fork testing** — verify the repo can be forked with Binder still working.
- **Raspberry Pi** — `scripts/setup-pi.sh` written, untested on real hardware.
- **IBM Quantum Ecosystem listing** — submit doqumentation.org to https://www.ibm.com/quantum/ecosystem.
- **Video subtitles — 4 missing** — 55/55 fully translated (EN + 17 langs). 4 IBM Video transcripts have no source subtitles (134371939, 134371940, 134371941, 134399598 — guide demos). Use `scripts/video-subtitle-cowork-prompt.md`. Whisper alternative: `pip install openai-whisper yt-dlp` (~5 min/video). Corrections dict in `generate-transcripts.py` (Kisket→Qiskit, Watchras→Watrous). Full status: `.claude/transcript-status.md`.
- **Copy code button** — Docusaurus supports natively via `themeConfig.prism`. May be disabled or hidden by swizzled `CodeBlock` in `src/theme/CodeBlock/`.
- **Review IBM tutorial survey links** — ~40 tutorials still link to IBM's `your.feedback.ibm.com`. `sync-content.py` already appends clarifying note + `<TutorialFeedback />`. Decide whether to further distinguish or strip.
- **i18n PNG deduplication** — translations under `i18n/<loc>/.../qiskit-addons/` still duplicate ~660 PNGs (~3–5 MB) per locale. Git dedupes blobs internally, but working tree grows linearly with locales. If size matters, build plugin or static-routes config to resolve `./output_N.png` from `docs/` when missing from locale.
- **Locale build: 62 MDX compilation failures from missing `static/docs/images/`** — Observed running `npm run build -- --locale de` (May 9 2026): 62 errors of the form `Markdown image with URL '/docs/images/guides/<page>/extracted-outputs/<uuid>.svg' couldn't be resolved`. Pattern is identical across `guides/qiskit-addons-aqc.mdx`, `guides/DAG-representation.mdx`, `guides/build-noise-models.mdx`, `guides/algorithmiq-tem.mdx`, etc. **Pre-existing and unrelated to any recent migration**. **Root cause**: `static/docs/` is gitignored (`.gitignore:42`); `sync_upstream_images()` in `scripts/sync-content.py` populates it from `upstream-docs/public/docs/images/{tutorials,guides}/`. In environments where the `upstream-docs/` submodule has never been initialized AND `sync-content.py` has not been run, those images are absent and the locale build aborts. CI deploy workflows (`deploy.yml`, `deploy-locales.yml`) run sync first so this does not affect production. **Action items**: (a) make `npm run build` fail-fast with a clearer message ("run `python scripts/sync-content.py` first") when `static/docs/images/` is missing, e.g. via a Docusaurus plugin's `loadContent` precondition or a `prebuild` npm script that probes for the dir; (b) consider letting `onBrokenMarkdownImages: 'warn'` apply to locale builds the same way `onBrokenLinks: 'warn'` already does, so a partial local build still completes for review; (c) document the dependency in the README's Development section ("First-time: `git submodule update --init && python scripts/sync-content.py`"). Won't be visible until the next time someone builds locales without a prior sync, but makes onboarding less confusing.

### Translation review procedures (changed 2026-09-30)

Rounds 9-15 (2026-09-22..30, claim #725) reviewed every locale; 7,632 of
7,633 page translations carry an Opus verdict. What changed in how rounds run:

- **Round driver** `translation/v2/round.py` (#878): a git worktree per
  locale from origin/main, one state file per round, messages built from the
  records, a delta re-read of upheld FAIL pages before shipping. A round no
  longer waits on another round's merge.
- **Per-locale completeness baseline** `translation/eval/completeness-baseline/<locale>.txt`
  (#876) replaces the single JSON: review PRs on different locales no longer
  conflict. Accept read false positives with `check-completeness.py --accept-new`.
  The sieve's numbers and line-shape checks were tightened in the same PR.
- **Fix waves** (#875): term sweeps take only genuine term swaps, a FAIL the
  gauge refuted is fixed as MINOR (record it with `make-gauge-run.py
  --record-result`), lone Naturalness nits are recorded but not rewritten.
  Sample with `--order risk` once a locale has no unread pages.
- **Naming policy** (#877): product, Qiskit Functions category and
  execution-mode names stay English everywhere (`ALWAYS_ENGLISH_NAMES`); a
  separate fix.py sweep converts the ~1,400 existing entries that translated
  them (claude/english-names-sweep).
- **Known mistranslations** (#879): `mine-known-mistranslations.py` proposes
  recurring wrong terms from the review records; vetted ones become
  `check-known-mistranslations.py` rules after their occurrences are fixed.
- **Auto-merge** is enabled on the repo: open review PRs with auto-merge on.
- **A review fix counts as read** (#907): only entries retranslated after an
  English change (`doq: translated after an English change`) are unread, so
  the delta pool is exactly the sync's retranslations. A re-read of all 174
  FAIL pages' fixes found 0 FAIL. `sample-deep-review.py --include-fixes`
  (used by `round.py verify`) still counts fixes. Entries stamped today are
  held back until tomorrow: review a sync's retranslations the day after.
- **Sync pipeline** (#910): display math always goes to Sonnet; `sync.py
  status` reads outputs as `apply` does; `sync.py redo --locales X` re-batches
  only what is still pending after a STOP; `sync.py bake` writes one fill
  workflow for every locale. `round.py` picks an unused seed (#911).
- **Consistency sweeps done**: product/category/mode names English (#882),
  untranslated title=/alt= attributes (#912, 514 → 57; the rest are technique
  names with acronyms), and one "Changelog" heading term per locale (#912).

Where outside help matters most now: fluent human spot checks of ar, ja and
ko (the most FAIL history), since model review is near saturation. Routine
model review is now: the weekly sync's retranslations (the day after the
sync), plus an occasional `--order risk` round.

### Recently Resolved

Moved to [`PROJECT_HANDOFF_ARCHIVE.md`](./PROJECT_HANDOFF_ARCHIVE.md) to keep this doc focused on current state + open items. The archive carries the full dated log (June 2026 sync `47abf7714` + 17-locale refresh + pipeline hardening; the May structural-FAIL backlog clear; Apr/Feb–Mar history). Add new resolved entries to the archive; keep only live TODOs above.

---

## Future Ideas

- Auto-discover YouTube mappings (currently 32 static entries).
- LED integration for RasQberry.
- Offline AI tutor (Granite 4.0 Nano).
- "Add Cell" scratch pad (full JupyterLab available as alternative).
- **Qiskit Global Summer School content** — labs from QGSS 2023/2024/2025 (`qiskit-community/qgss-2025` etc.). Curated labs as a "Summer School" section. Version-pinned to specific Qiskit releases — needs compatibility review. See [qgss-2025](https://github.com/qiskit-community/qgss-2025).

---

## Related Resources

- **RasQberry:** https://github.com/JanLahmann/RasQberry-Two
- **Content source (upstream):** https://github.com/Qiskit/documentation
- **IBM Quantum:** https://ibm.com/quantum
- **IBM Quantum Platform:** https://quantum.cloud.ibm.com
- **Docusaurus:** https://docusaurus.io
- **Archived history:** [`PROJECT_HANDOFF_ARCHIVE.md`](./PROJECT_HANDOFF_ARCHIVE.md)

---

## Operational Maturity Workstreams (May 2026 handoff)

Handover from another developer. The platform's core differentiators (open, no-account, multilingual, mobile, CC BY-SA, no server-side proxy) are working well. Next round of work focuses on the **operational layer**: making the platform feel reliable and well-organized for instructors, course authors, and event organizers who want to point their audiences at it.

**Reference target for first deliverables:** QGSS content on GitHub under `qiskit-community` (Apache-2.0) — `qgss-2025`, `qgss-2024`, `qgss-2023`, plus `qgss-2025-lecture-notes`. Structure: `lab-0/` … `lab-4/`, `solutions/`, `community-labs/`, `functions-labs/`, `lecture_supplementary/`. Drop-in compatible with doQumentation's existing notebook execution model.

### Architectural constraints (do not violate)

- No user accounts, no server-side state
- No server-side proxy for IBM Quantum API calls — users authenticate with their own IBM Cloud tokens
- Two backends remain: MyBinder (PoC/demo) and IBM Code Engine (production)

### Workstreams

#### 1. "Launch on doQumentation" badge + URL flow

A GitHub README badge that opens any public notebook repo in doQumentation's execution environment.

```
[![Launch on doQumentation](badge.svg)](https://doqumentation.org/launch?repo=qiskit-community/qgss-2025&path=lab-0/lab0.ipynb&env=qgss-2025)
```

Scope:
- URL pattern: `repo`, `path` (optional, defaults to repo root listing), `env` (optional, references a named environment — see workstream 2), `branch` (optional, defaults to `main`)
- Pull notebook from `raw.githubusercontent.com`
- Spawn CE (or Binder) session with the requested environment
- Open in existing execution UI

Highest distribution leverage of any item here — it lets other people's repos point at us.

#### 2. Named, pinned environments with a public registry

Today the CE image is general-purpose. Move to *named environments* that pin known-good dependency sets so courses don't break when Qiskit ships changes.

Scope:
- Each environment = a public GitHub repo with a Dockerfile and a manifest (name, description, package list, Qiskit version)
- A registry (could be a single repo with one folder per environment, or a JSON index)
- Launch URL references environments by name: `env=qgss-2025`, `env=qiskit-1.x-stable`, `env=qgss-2024`
- Community contributions via PR — no auth needed
- Start with: `qgss-2023`, `qgss-2024`, `qgss-2025`, `qiskit-default`

First concrete addition: QGSS 2025 needs `qiskit`, `qiskit-ibm-runtime`, `qiskit-aer`, `qiskit-addon-sqd`, `pylatexenc`, `matplotlib`. The `qiskit-addon-sqd` is the main delta from current image.

> **Update (May 15, 2026):** [QuBins/qiskit-images](https://github.com/QuBins/qiskit-images) now covers the spirit of this workstream — it publishes versioned Qiskit images (`ghcr.io/qubins/images:{1.4..2.4,latest}-{small,xl}` — GHCR package name is `images`, not `qiskit`) with mybinder stub branches, daily-rebuilt and Trivy-gated. doQumentation already consumes `qiskit-images/2.3-xl` (PR #52). Workstream 2 reshapes to: use QuBins tags as `env=` values, plus a small JSON registry mapping friendly names (`qgss-2025`) to QuBins tags, and contribute any QGSS-specific dep deltas (e.g. `matplotlib`) back to QuBins.

#### 3. Per-event onboarding pages

Dedicated landing pages for specific cohorts or events, so each audience has a polished entry point rather than landing on generic docs.

Scope:
- Template at `doqumentation.org/events/<event-slug>`
- Per-event: intro, prerequisites, "Launch on doQumentation" buttons for each lab, language toggle, link to original repo, link to lecture notes
- Initial pages: `events/qgss-2025`, `events/qgss-2024`, `events/qgss-2023`, plus a template for upcoming Southeast Asia workshops
- Should be just-MDX, no backend

#### 4. Job status widget for real-hardware runs

When users run cells against real IBM Quantum hardware via their own token, surface job status inline.

Scope:
- Lightweight widget that queries IBM Quantum Runtime API *with the user's own token* (no proxy)
- Shows: job ID, status, queue position, estimated wait, link to IBM Quantum Platform for details
- Renders in notebook or as a sidebar
- Crucially: token stays in the browser, all calls go directly to IBM endpoints — preserves the no-proxy architecture

#### 5. Course-as-structured-path metaphor

Move from flat tutorial lists to explicit learning paths: a course = ordered notebooks with prerequisites and a defined progression.

Scope:
- Course manifest format (YAML or JSON): ordered notebooks, prerequisites, suggested time, optional/required tags
- Course landing page: visual progression, "next/previous" navigation between notebooks
- Progress hints via `localStorage` (no accounts, no server state) — checkmarks, "resume where you left off"
- Convert existing courses to the new format as a migration step

### Suggested sequencing

1. **Workstream 2** (named environments) first — workstream 1 depends on it for the `env=` parameter to mean anything. Now mostly a thin layer over QuBins.
2. **Workstream 1** (launch badge + URL flow) second — unlocks distribution.
3. **Workstream 3** (per-event pages) third — gives 1 and 2 a showcase. Build `events/qgss-2025` as the reference page.
4. **Workstream 5** (course paths) fourth — bigger refactor, less time-sensitive.
5. **Workstream 4** (job status widget) fifth — nice-to-have polish, not blocking other deliverables.

The first three together form a coherent demo: past years of QGSS, runnable in any browser, on any device, in multiple languages, with no signup.

### Out of scope (explicitly do not build)

- User accounts, login, identity
- Persistent per-user notebook state across sessions
- Autograder / submission tracking
- QPU credit management
- Any server-side proxy for IBM Quantum API calls
- Cross-SDK conversion (Cirq, Braket, etc.) — Qiskit-only by design
- AI features beyond the existing multi-tier AI strategy (Granite in-browser default, BYOK watsonx.ai, BYOK Anthropic)

### Open questions

- Environment registry: pure mapping to QuBins tags, or also accept arbitrary Dockerfile-repo entries for projects that need something QuBins doesn't ship?
- Launch URL: should it accept arbitrary GitHub repos, or whitelist `qiskit-community` + a few trusted orgs initially? (Security/abuse consideration.)
- Job status widget: pure-frontend (fetch from IBM Runtime API directly) or Jupyter notebook extension? (Pure-frontend preserves the architecture better.)
- Course manifest: define our own or adopt an existing standard (e.g., Jupyter Book's `_toc.yml`)?

---

## Translation drift-detection — coordination note (May 2026)

**Context:** This session focused entirely on translation review quality. Built a
three-class drift-detection toolchain (untranslated EN paragraphs, EN-content
drift since promote, foreign-script contamination), fixed ~150 translator-omission
paragraphs across all 17 locales + 9 dialects, and cleaned 80 invisible Cyrillic
homoglyph contaminations. The prose-drift lint is now at 4 irreducible WARNs.

**The pipeline restructure may silently break the drift detection.** It hooks
into the promote/sync/status machinery — please check these 4 touchpoints:

1. **`promote-drafts.py` baseline refresh.** Added a hook that writes
   `translation/baseline-hashes.json` on every successful promote (functions
   `load_baselines`/`save_baselines`/`update_baselines`, called at end of
   `main()`). If promote-drafts was replaced/restructured, this hook is orphaned
   → freshly-promoted files will show false drift forever.
2. **`check-translations.yml`** gained two steps after `sync-content.py`:
   `update-en-passage-hashes.py` then `validate-translation.py --check-drift`.
   Verify they still run at the right point relative to the new sync flow.
3. **`status.json` schema dependency.** `bootstrap-passage-hashes.py` and
   `--check-drift` filter on `status[locale][path].status == "promoted"`. If
   the new pipeline changed that field's name/values, drift silently reports 0.
4. **Baseline staleness.** `baseline-hashes.json` + `en-passage-hashes.json`
   were bootstrapped against current `docs/`. After any bulk retranslate,
   re-run `python translation/scripts/bootstrap-passage-hashes.py` or drift
   fires on every retranslated file.

**Unrelated follow-ups (not blockers):**
- ~~EN-source bug: `docs/tutorials/chsh-inequality.mdx` figure caption~~
  **STRUCK / NOT A BUG (verified 2026-05-17):** the EN at
  `chsh-inequality.mdx:233` is self-consistent — dash-dotted lines = quantum
  bounds ($\pm 2\sqrt{2}$), dashed = classical ($\pm 2$), matching the
  plotting code. The original label swap was translator-tool-side only and is
  already fixed in the affected locales. Do **not** file an upstream issue or
  act on this bullet.
- BLN/AUT dialects: spot-check found several files that are Standard German with
  only sparse dialect tokens. Stylistic, low priority.
- Defer promoting prose-drift WARN→ERROR in CI until the pipeline settles.

---

*Last updated: May 15, 2026 (added Operational Maturity Workstreams handoff — launch badge, named environments, event pages, job-status widget, course paths; + translation drift-detection coordination note)*
