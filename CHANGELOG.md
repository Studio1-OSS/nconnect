# Changelog

User-visible changes to NConnect, newest first. This changelog starts at
0.14.0; earlier release history remains in Git.

## 0.28.3 - 2026-12-24

### Fixed

- `ngrok` still opened Grok Build for installs upgraded from NebiusRelay.
  0.28.2 removed the alias from `~/.nconnect/bin`, but the copy in
  `~/.nebiusrelay/bin`, which the old installer put first on PATH, stayed.
  NConnect now removes it there and in `~/.nebiuslink/bin` too (only its own
  generated wrapper, and PATH links to it), and the NebiusRelay migration no
  longer recreates it. Other old `n*` commands keep working.

## 0.28.2 - 2026-12-24

### Removed

- The `ngrok` alias for Grok Build. NConnect's bin directory comes first on
  PATH, so the alias hid the real ngrok tunnel tool for anyone who has both.
  Use `nconnect grok`. The installer no longer creates it, and the CLI deletes
  the one an earlier install left (only NConnect's own wrapper, and PATH links
  to it; a real or edited `ngrok` is never touched), even with auto-update off.

## 0.28.1 - 2026-12-24

### Fixed

- The one-command install and launch did not work on macOS. The installer gave
  the agent `/dev/tty` as input, which macOS cannot watch with kqueue: the API
  key prompt ignored typing, Claude Code crashed with "EINVAL: invalid
  argument, kqueue", and Codex, Grok Build, OpenCode and Unreal Agent failed
  too. It now passes on the terminal the command was run in.
- Installing Claude Code or OpenCode through NConnect left a command that could
  not start under npm 12, which skips install scripts unless they are allowed.
- Without npm, NConnect offered an npm command that could only fail. It now uses
  the vendor's own installer for Claude Code, Codex and OpenCode, and says what
  to install first for Pi, DeepSeek Harness (Node.js) and Unreal Agent (Go).
- An agent installed in its usual place but not yet on PATH, such as Unreal
  Agent in `~/go/bin`, is now found and launched.
- `--model` with an id that does not exist launched Claude Code on the default
  model without a word. It is now an error, for OpenCode as well.
- A slow first request for the model list made valid models such as GLM-5.4
  look unsupported. A first launch now tries again, a failed refresh keeps the
  cached list, and if the list cannot be loaded the error says so.
- Every agent asks for a Nebius API key on first run. Hermes, Grok Build, Prime
  Agent, DeepSeek Harness and Unreal Agent stopped with an error instead.
- Keys are checked with Nebius when entered, and a rejected key is asked for
  again. `nconnect configure` replaces a saved key that no longer works; it used
  to keep it. Launching with a rejected key stops with a clear message.
- `--api-key` works when no key is saved, and is used to load the model list.

## 0.28.0 - 2026-12-22

### Added

- Install and launch in one command. Arguments after `sh -s --` are passed
  to `nconnect` once it is installed:
  `curl -fsSL https://nconnect.sh/install.sh | sh -s -- --model zai-org/GLM-5.4 claude`.
  The installer reconnects the terminal before launching, so the Nebius API
  key prompt and the offer to install a missing agent still work through the
  pipe. With no arguments the installer behaves as before.

### Fixed

- Claude Code's Haiku tier (subagents set to Haiku, and Haiku in `/model`)
  went to MiniMax M3.1 Flash, which Nebius has retired, so those calls failed
  with "There's an issue with the selected model". The tier is now picked
  from the live catalog: the first of MiniMax M3.1 Flash, Inkling 2 Small,
  DeepSeek V4.1 Flash 1017 and Nemotron 3.5 Lightning that Nebius serves,
  else the default model. Today that is Inkling 2 Small. In current Claude
  Code, Explore runs on the session model and was not affected.

### Removed

- MiniMax M3.1 Flash and Qwen3 235B Instruct, no longer served by Nebius,
  from the README and `llms.txt`.

## 0.27.0 - 2026-11-16

### Removed

- Models Nebius no longer serves (checked 2026-11-16): Kimi K2.6, Kimi K2.7
  Code, DeepSeek V4 Pro, DeepSeek V4.1 Flash and Qwen 3.5 397B (404), and
  DeepSeek V4 Flash 0731 (403). They are gone from the picker, the bundled
  catalog, the docs and the site.

### Fixed

- Auto's fast tier sent every routine task to DeepSeek V4 Flash 0731 and got
  a 403. Fast now uses GLM 5.3 Flash and balanced uses GLM 5.3 (each tier's
  previous second choice); a balanced task with an image moves up to Kimi K3.
  All three tiers hold 1M tokens, so Auto now advertises a 1M window. The
  published 24% benchmark saving was measured on the old lineup.
- Claude Code's built-in subagents (Explore and the other Haiku-tier calls)
  went to Kimi K2.7 Code and failed. They now use MiniMax M3.1 Flash.
- The outage fallback (`NCONNECT_FALLBACK_MODEL`) was Kimi K2.6, so a retried
  request failed again. It is now Kimi K3.1 Pro.
- Nemotron 3.5 Super VL is now the first model used to describe images for
  text-only models, in place of Kimi K2.6.

### Changed

- The OpenCode and Unreal Agent tutorials now use Qwen 3.8 27B and Kimi K3.1
  Pro, at new URLs (the old ones redirect). The DeepSeek Harness tutorial uses
  DeepSeek V4 Pro 0813.

### Added

- Inkling 2 Small by Thinking Machines (`thinkingmachines/Inkling-2-Small`,
  Claude alias `nebius-inkling-2-small`): 1M context, images, tools and
  reasoning at $0.30 / $1.00 per M tokens. It is in the bundled catalog. It
  still reasons at effort `none`, so `none` also sends
  `chat_template_kwargs.thinking: false`, which stops it.
- The site's launch banner now announces Inkling 2 Small, replacing Kimi K3.1
  Pro.
- More Nebius models with names and Claude aliases: Nemotron 3 Ultra, Nemotron
  3 Super, Nemotron 3 Nano, gpt-oss 120B, Hermes 4 405B, Qwen3 235B Instruct
  and Qwen3 30B Instruct. gpt-oss 120B only takes `low`, `medium` and `high`,
  so `none` is sent as `low` and `max` as `high`. Nemotron 3 Nano answers
  with an empty reply at `none`, so it is raised to `low`.
- Kimi K3.1 Pro (`moonshotai/Kimi-K3.1-Pro`, Claude alias
  `nebius-kimi-k3-1-pro`): 1M context, images, tools and reasoning, at $2.00 /
  $10.00 per M tokens against Kimi K3's $3.00 / $15.00. It sits next to Kimi K3
  in the picker and is in the bundled catalog. It rejects `xhigh` effort; the
  Claude Code and Codex proxies already send `max` for it.
- The site's launch banner now announces Kimi K3.1 Pro, replacing Muse Spark
  Open.
- New Nebius models with names and Claude aliases: DeepSeek V4.1 Flash 1017,
  DeepSeek V4.1 Flash, MiniMax M3.1 Flash, Reflection Beam, Qwen 3.8 27B,
  Nemotron 3.5 Super VL and Nemotron 3.5 Lightning. All are in the bundled
  catalog, so they can be picked offline too.

### Changed

- Costs now use the cached-input price Nebius publishes, so a session with
  many cache hits reports less than before. `NCONNECT_CACHE_READ_RATIO` now
  applies only to a model with no published cached price.
- Reflection Beam now gets a reasoning effort: `low` by default, since it
  rejects `none`. Before, no effort was sent, so effort settings had no effect.
- Qwen 3.8 27B gets `xhigh` when `max` is asked for, since it rejects `max`.
- Nemotron 3.5 Super VL is the vision fallback after Kimi K2.6.
- The bundled catalog is refreshed from Nebius. GLM 5.2, GLM 5.3, DeepSeek V4
  Pro 0813 and MiniMax M3 now show a 1M context.

### Fixed

- Qwen 3.5 397B and Qwen 3.8 27B no longer fail in Claude Code and Codex with
  `System message must be at the beginning`. Models that take one system
  message now get all of it at the start. Gemma 3 27B gets the same handling.

### Removed

- `deepseek-ai/DeepSeek-V4-Flash` and `Qwen/Qwen2.5-VL-72B-Instruct`, which
  Nebius no longer serves. DeepSeek V4 Flash 0731 and DeepSeek V4.1 Flash are
  the fast alternatives.

## 0.26.1 - 2026-10-19

### Fixed

- Auto can now escalate a task to Reflection Beam (`reflection/beam`). Beam
  rejects a request when any earlier assistant turn arrives without its
  reasoning, and under Auto those earlier turns can come from DeepSeek or Kimi,
  which leave none. The first escalation to Beam then failed with
  `The assistant turn at messages[N] is missing its reasoning`. nconnect now
  sends Beam's own reasoning back whatever the reasoning-history setting, and
  gives a turn that has none an explicit label saying no reasoning was
  recorded for it. Fixed Beam was not affected.

## 0.26.0 - 2026-10-16

### Changed

- Auto's default tiers are now DeepSeek V4 Flash 0731 (fast), Kimi K2.6
  (balanced) and Kimi K3 (strong), the lineup measured in the 0.24.0
  benchmark. With Jev deciding, it cost 24% less than fixed Kimi K3 on 50
  coding tasks (40 against 42 passed) and 93% less on 30 extraction,
  classification, lookup and policy tasks.
- A fast task with an image goes to GLM 5.3 Flash, since DeepSeek V4 Flash
  0731 reads no images. A balanced conversation over 262K tokens goes to
  GLM 5.3. Auto now tells harnesses it holds 262K tokens rather than 1M, so
  they compact in time for Kimi K2.6.
- Auto no longer raises the reasoning effort on a harder task's first turn
  unless `NCONNECT_AUTO_EFFORT=on`. On the benchmark it sent hard tasks down
  longer paths without passing more of them.
- DeepSeek V4 Flash 0731 is in the bundled catalog (Claude alias
  `nebius-deepseek-v4-flash-0731`), so Auto can use it before the live
  catalog loads.

## 0.25.0 - 2026-10-16

### Added

- Muse Spark Open (`meta-models/muse-spark-open`), Meta's new open model on
  Nebius Token Factory: an 816B-parameter mixture of experts with about 42B
  active, for coding and agentic work, with image input, reasoning, tool use
  and a 1M-token context, at $1.25 / $4.25 per million input/output tokens.
  Pick it with `nconnect --model meta-models/muse-spark-open <harness>`; the
  Claude Code alias is `nebius-muse-spark-open`. It stays selectable even
  before Nebius's default catalog lists it.
- Muse Spark Open accepts only `low`, `medium`, `high` and `xhigh` as a
  reasoning effort and answers `none` and `max` with an error. NConnect sends
  it `low` in place of `none` (the default) and `xhigh` in place of `max`.

## 0.24.0 - 2026-10-16

### Added

- DeepSeek V4 Flash 0731 takes a reasoning effort, with `low` as its floor: at
  `none` it could loop for tens of thousands of tokens in one Claude Code
  reply.
- Kimi K2.6 ignores `reasoning_effort`, so at effort `none` NConnect now turns
  its thinking off through its chat template instead.

### Changed

- GLM 5.3 takes a reasoning effort, with `low` as its floor. It ignored
  `none` and reasoned about 1,700 tokens per call; `low` keeps it short.
- Auto no longer treats Claude Code's "Output token limit hit" and empty-reply
  nudges as new prompts, so a task no longer asks the decider again or changes
  model halfway through.
- Permission refusals ("This command requires approval" and similar) no longer
  count as failed tool calls, so a locked-down session no longer escalates a
  task to the strong tier.
- The decider's routine tier now covers new code whose behaviour a spec,
  examples or tests spell out. Jev had been calling almost every coding task
  moderate.
- With `NCONNECT_AUTO_DECIDER=jev`, DeepSeek V4 Flash 0731 as the fast tier,
  Kimi K2.6 as balanced, Kimi K3 as strong and `NCONNECT_AUTO_EFFORT=off`,
  Auto cost 24% less than fixed Kimi K3 on a 50-task coding benchmark (40
  against 42 passed), and 93% less on 30 extraction, classification, lookup
  and policy tasks (29 against 24 passed).

## 0.23.0 - 2026-10-09

### Added

- Auto has three tiers instead of two: fast (GLM 5.3 Flash), balanced
  (GLM 5.3) and strong (Kimi K3). A moderate task no longer has to choose
  between the cheapest model and the most expensive one.
- Auto can let a model judge how hard a task is, instead of keyword rules. Set
  `NCONNECT_AUTO_DECIDER` to `nebius` (a small Nebius model answering in one
  token, nothing else to set up), `jev` (TypeSafe's hosted Jev model, with
  `TYPESAFE_API_KEY`) or `laya` (the open Laya model run locally with
  `laya-serve`). The decider is asked once per typed prompt, the tool calls
  that follow reuse its answer, and the keyword rules take over when it is
  slow, down or unsure. On 34 labelled prompts across the three tiers the
  keyword rules picked the right tier 11 times; the Nebius model and Jev each
  picked it 31 times.
- Each Auto tier is now a list of candidates, and Auto uses the first one that
  can do what the task needs. A balanced task that carries an image goes to
  Kimi K2.6 rather than the text-only GLM 5.3. The tier settings accept
  lists and wildcards (`*flash*`, `moonshotai/*`), `NCONNECT_AUTO_MODELS` is
  an allow list, and `NCONNECT_AUTO_EXCLUDED_MODELS` an exclude list that
  always wins.
- A benchmark for Auto lives in `packages/tests/benchmarks/auto-routing`:
  twelve coding tasks with hidden tests, run on fast-only, strong-only and
  Auto. On its first run the fast model alone matched Auto's pass rate at a
  sixteenth of the cost; see its README before relying on Auto to save money.
- `NCONNECT_AUTO_COST_TIER` (`low`, `medium`, `high`) sets how readily Auto
  pays for a bigger model.
- `NCONNECT_AUTO_PER_TURN=on` lets the follow-up turns of a task run one tier
  down once it is under way, and back up after a failed tool call. Off by
  default.
- Auto raises the reasoning effort on the first turn of a harder task, for
  models that take one. `NCONNECT_AUTO_EFFORT=off` turns that off.
- The cost line printed when a session ends lists each model it ran on, so
  you can see what Auto picked. Responses also name the model that ran.

### Changed

- With the default keyword rules, a long prompt now earns the balanced tier
  rather than the strong one.
- Auto's settings, including the tier models, are read from the environment
  you launch from and travel with the session. They used to be read from the
  daemon's environment, which could be stale.

## 0.22.3 - 2026-10-08

### Fixed

- `nconnect image describe` spend now appears in `nconnect usage`, under the
  tool `image` and the model that read the image. The command calls Nebius
  directly rather than through the daemon, so its spend was missing from the
  report.

## 0.22.2 - 2026-10-08

### Fixed

- Auto no longer sends every Claude Code request to the strong model on a
  default install. Claude Code sends effort level "high" on every request
  unless the user has set a different one, and Auto treated "high" as a
  request for more thought. With default settings that routed even a one-word
  reply to Kimi K3, about 20x the price, in both the Claude Code CLI and
  Claude Desktop. Only a level above the default (max) now counts. It went
  unnoticed in earlier testing because the test machine had the effort level
  set to medium.
- Compaction summaries now keep standing instructions from the user, such as
  preferences, rules and values they asked the agent to remember. NConnect's
  shortened compaction prompt asked only for coding state, and in a real
  session the agent could no longer recall a value given at the start. On the
  captured request, the old prompt dropped it in 1 of 6 summaries and the new
  one kept it in 6 of 6.

## 0.22.1 - 2026-10-08

Fixes from an end-to-end test of every installed harness on the 0.22.0 release.

### Fixed

- `nconnect usage` reports an Auto session under the models it actually ran
  on. It was grouping each session under its launch model, so Auto appeared as
  a model of its own and the split between GLM 5.3 Flash and Kimi K3 was
  hidden. The same applied to a session whose model was switched mid-way.
  Totals were always right; only the breakdown was wrong.
- Hermes one-shot runs (`nhermes -z "..."`) now work in the directory you
  launched from. Hermes falls back to the home directory when its
  `TERMINAL_CWD` is unset, so tasks read and wrote files in `~` instead of the
  project. NConnect now sets it to the launch directory unless you set one.
- The installer no longer fails after installing Bun when `BUN_INSTALL` points
  somewhere other than `~/.bun`.
- `nconnect claude-desktop` says when Nebius's live model list could not be
  fetched and the picker was given the smaller bundled list, instead of
  leaving half the lineup with no explanation.
- Claude Code turns that follow a tool search are no longer treated as
  carrying images, which skipped the fast context-size estimate for them.

## 0.22.0 - 2026-10-07

### Added

- `nconnect claude-desktop` routes the Claude desktop app to Nebius models
  (beta, macOS and Linux). It uses Claude Desktop's third-party inference mode
  with a gateway pointed at the local daemon, in that mode's separate profile,
  so the Anthropic login, chats and settings are untouched.
  `nconnect claude-desktop off` removes exactly what was added and re-applies
  whatever was applied before; `status` shows which is active. The model
  picker lists the selected model, Auto and the rest of the lineup, and spend
  appears in `nconnect usage` as `claude-desktop`. Claude Desktop rejects
  non-Anthropic model names unless its `unstableDisableModelVerification`
  setting is on, so NConnect sets it; a Claude Desktop update may remove that
  setting.

## 0.21.0 - 2026-10-07

### Added

- `nconnect image describe <file-or-url> [question]` asks a vision model about
  an image from the terminal, without starting a coding agent. It reads PNG,
  JPEG, GIF and WebP files or an image URL, defaults to GLM 5.3 Flash, and
  takes any image-capable model with `--model`. The answer goes to stdout and
  a token and cost receipt to stderr; `--json` prints both as JSON. Nebius
  Token Factory serves no image-generation models, so `image generate` and
  `image edit` explain that instead of running.

## 0.20.0 - 2026-10-07

### Added

- Auto routing. `nconnect --model auto <harness>` picks the model for each
  task, with every harness: Claude Code, Codex, ChatGPT Desktop, OpenCode, Pi,
  Prime, Hermes, DeepSeek Harness, Grok Build and Unreal Agent. Routine work
  uses the fast default (GLM 5.3 Flash); the strong model (Kimi K3, about 20x
  the price) is used when the task earns it - a high effort level, a request
  to think hard, hard work such as debugging or a refactor, a long prompt, a
  task where tool calls keep failing, or plan mode in Claude Code. The tool
  calls that follow a prompt stay on the model that prompt was routed to.
  Routing is decided locally in the daemon, with no extra model call, and a
  harness's own background calls always use the fast model. The harnesses
  that normally talk to Nebius directly go through the daemon when on Auto.
  `NCONNECT_AUTO_FAST_MODEL` and `NCONNECT_AUTO_STRONG_MODEL` change the two
  models. Auto is opt-in; nothing changes for an explicit model.

## 0.19.0 - 2026-10-07

### Changed

- Claude Code now sends images straight to models that can see. With the
  default GLM 5.3 Flash, Kimi K3 or Kimi K2.6, a pasted screenshot or an image
  a tool returned reaches the model as an image, instead of being replaced by
  another model's text description. That removes one extra model call per
  image and nothing is lost in a summary. Text-only models keep the
  description path. Only the 8 most recent images stay as images; older ones
  are described once, so a long session of screenshots does not re-send every
  image each turn. `NCONNECT_CLAUDE_IMAGES=describe` restores the old
  behaviour.

### Fixed

- GLM 5.3 Flash and Kimi K3 are marked as accepting images everywhere: the
  README, llms.txt, the docs site, and the bundled offline catalog, which
  still listed both as text-only. A probe image sent to Nebius was read
  correctly by both, matching Nebius's live catalog.

## 0.18.0 - 2026-10-06

### Added

- `nconnect models` lists the live Nebius lineup NConnect routes to: the id to
  pass to `--model`, context window, input/output price per million tokens,
  and where each model is used - the default, the Claude Code `/model` tier it
  fills, the model for Claude Code's background calls, vision support.
  `--all` adds models kept out of the picker (no tool calling) and `--json`
  prints machine-readable rows. It loads the catalog the same way a launch
  does (cached for hours) and flags bundled fallback models that Nebius's live
  list does not include.

## 0.17.0 - 2026-10-06

### Changed

- Renamed the project to NConnect. The CLI is now `nconnect` (the `nclaude`,
  `ncodex`, ... aliases are unchanged), env vars use the `NCONNECT_` prefix and
  local state lives in `~/.nconnect`.
- The model picker now lists new Nebius models newest-first (by models.dev
  release date) right after the curated flagships, instead of alphabetically at
  the end. Capability flags the Nebius API does not publish - whether a model
  calls tools or reasons, its output cap - are filled from
  [models.dev](https://models.dev/providers/nebius). Nebius remains the source
  of truth for which models exist, their context window and vision support.
  Models that cannot call tools are kept out of the picker. models.dev is
  cached for a day and never blocks a launch; `NCONNECT_MODELS_DEV=off`
  disables it.
- Claude Code's background calls now run on a cheap model. In
  `--permission-mode auto`, Claude Code judges every shell command with a
  safety-classifier call that carries the session transcript and goes to the
  Sonnet tier - Kimi K3, the most expensive model in the menu - whatever
  model the session uses. That classifier and the session-title call now go to
  `NCONNECT_BACKGROUND_MODEL` (default: GLM 5.3 Flash, keeping its reasoning
  floor so verdicts stay clean). In a measured auto-mode session this cut the
  cost about 3x. `NCONNECT_BACKGROUND_MODEL=off` restores the old behaviour.

### Fixed

- Background calls are never remembered as your Claude model. The auto-mode
  classifier asks for the Sonnet tier (Kimi K3) on every shell command, and
  NConnect recorded it as your last-used model, so the next launch could start
  on the most expensive model in the menu.
- The model catalog: a corrupt models.dev cache no longer stops the live
  Nebius list from loading; launch never waits on models.dev (it refreshes in
  the background); `--model <id>` works for models hidden from the picker; only
  real release dates order the picker.
- `nunreal > out.jsonl` no longer shows the task prompt into the redirected
  output (and hangs); `nunreal -- "fix the tests"` treats plain text as the
  prompt; a typed task no longer drops flags like `-workspace`.
- nebiusrelay migration hardening: only exact generated wrappers are
  rewritten; a failed `launchctl`/`systemctl` is never read as "service
  removed", and the cleanup retries at most once a day so it cannot stall
  startup; stale PATH links are repaired even without `~/.nebiusrelay`; the
  installer only replaces wrappers that run one of our own bundles.
- The older Claude Code session-title prompt is routed to the background
  model too. The landing page counts nine harnesses.

## 0.16.5 - 2026-10-06

### Fixed

- Claude Code's `/model` menu no longer shows Anthropic's "Fable 5.1".
  Claude Code 2.1.289 added a fourth tier (`ANTHROPIC_DEFAULT_FABLE_MODEL`)
  that NConnect did not fill, so the row advertised a model you were not
  getting - choosing it silently fell back to your session model. The Fable
  tier now maps to a distinct Nebius model (GLM 5.3 with the current catalog).

## 0.16.4 - 2026-10-04

### Fixed

- Stale command links from older installs no longer shadow the new commands.
  The installer used to skip an existing `nclaude` (etc.) it did not create,
  so a link into an old `~/.nebiuslink/bin` or `~/.nebiusrelay/bin` ahead on
  PATH kept running an old bundle forever. The installer now replaces links
  and wrappers left by any previous generation of this tool, and the
  migration repoints such PATH links on start for auto-update users who
  never re-run the installer.

## 0.16.3 - 2026-10-04

### Fixed

- The nebiusrelay → NConnect migration finishes its install step on a later
  run too. If something else (a dev build, a fresh `nconnect` alongside) had
  already marked the migration done, an updated legacy install kept running
  from `~/.nebiusrelay/bin` with its old wrappers and never updated again.
  The bundle install and wrapper rewrite are now checked on every start.

## 0.16.2 - 2026-10-04

### Fixed

- Existing `nebiusrelay` installs now migrate to NConnect automatically. The
  first run after the rebrand carries `~/.nebiusrelay` (API keys, preferences,
  usage history, harness state) over to `~/.nconnect`, installs the bundle at
  its new location, rewrites the old `nebiusrelay`/`n*` wrappers to run it,
  stops the old daemon and removes the old login service. Before this, an
  updated install lost its configuration and stopped updating.
- `NEBIUSRELAY_*` environment variables keep working as their `NCONNECT_*`
  equivalents when the new name is unset.
- `nebius-tf-relay.vercel.app` redirects to `nconnect.sh`, and the old bundle
  URL `/nebiusrelay.js` serves the current bundle again.

## 0.16.1 - 2026-09-23

### Fixed

- `nunreal` in a terminal now prints readable output - the assistant's replies
  and the tools it calls - instead of the runner's raw JSON event log. Piped
  output is unchanged, so scripts still get the JSONL.
- `nunreal -- -workspace <dir>` with no task asks for one instead of waiting
  silently on stdin; only `-p` or a positional JSON request counts as a task.

## 0.16.0 - 2026-09-23

### Added

- Unreal Agent (`nconnect unreal`, alias `nunreal`): Unreal Labs' async-first
  harness. Its runner speaks only the OpenAI Responses API, so it is proxied
  through the daemon like Codex and gets the same cost metering, retries and
  model fallback. Configured entirely through env vars for the run; the Nebius
  key stays inside the daemon.
  A bare `nunreal` (or picking it from the launcher menu) asks for the task
  instead of waiting silently on stdin.

## 0.15.4 - 2026-09-11

### Added

- GLM 5.3 (`zai-org/GLM-5.3`) and DeepSeek V4 Pro 0813
  (`deepseek-ai/DeepSeek-V4-Pro-0813`) in the shared model catalog, with Claude
  aliases and offline fallback metadata verified against Nebius's verbose API.
  Live pricing and context limits take precedence when available. The default
  remains GLM 5.3 Flash.
- Updated landing-page and documentation model lists, model-selection examples,
  and the LLM-readable guide's default-model and Codex flag guidance.

## 0.15.3 - 2026-09-07

### Fixed

- `nconnect configure` no longer crashes on untouched or navigation-key
  password input (#3). The Clack patch initializes password state, guards empty
  rendering, and keeps Bun readline input masked instead of echoing secrets.
- `ncodex --model` and `-m` honor the requested model. Invalid explicit model
  names fail clearly rather than silently selecting a remembered/default model.
- Codex image-file arguments and literal prompt separators are preserved, and
  both string and nested image URLs survive Responses-to-chat translation.
  Image input still requires a vision-capable model and native harness support.
- The installer works with POSIX shells without `pipefail`, including dash.

### Added

- Regression coverage for configure/password input, Codex model and image
  arguments, request image translation, and repeat installs of all eight wrappers.
- Documentation for Codex vision-model selection and image-file attachments.

## 0.15.2 - 2026-09-01

### Fixed

- Long contexts recover instead of failing. 0.15.1 taught the retry to read
  Nebius's error, but it still could not land: the "input tokens" figure in that
  error is not measured, it is back-computed from the `max_tokens` you sent.
  Every observed case satisfied `reported_input = ceiling + 1 - requested_output`
  exactly, so as the retry clamped output the reported input grew to match and
  the request looked like a near-miss forever. The relay now prefers its own
  measurement of the payload whenever that is larger, and widens its safety
  margin on each attempt so the ladder converges rather than re-trying the same
  near-miss until it gives up.
- A second Nebius phrasing is understood: `your prompt contains at least N input
tokens`, plus the machine-readable `(parameter=input_tokens, value=N)` tail.

## 0.15.1 - 2026-08-31

### Fixed

- Context overflow now recovers instead of failing the turn. Nebius phrases its
  error with "of" and "from the input messages"; the parser recognised neither
  wording, so the reactive context-fit retry could not read the ceiling and gave
  up. Any turn that exceeded the window
  returned a hard 500 where the proxy should have clamped `max_tokens` and
  retried silently. All four known phrasings (Nebius, vLLM, Kimi/Moonshot
  parenthetical, and `request resolved to`) are now pinned by tests.
- `ndeepseek --model X` is honored again. dsh persists the model last picked in
  its web UI to `$DSH_HOME/settings.yaml`, and that setting outranks the config
  the relay generates - so the model you asked for was silently ignored while
  the banner still announced it. Measured: a run launched as GLM 5.3 Flash
  billed at DeepSeek V4 Pro's rate. The relay now runs against a throwaway
  `DSH_HOME` with only that override removed; your real `~/.dsh` is untouched.

### Added

- `ndeepseek --profile <name>`, so `--profile headless "task"` answers one task
  and exits. Previously the relay always booted dsh's web UI, which cannot be
  scripted.

## 0.15.0 - 2026-08-29

### Changed

- **GLM 5.3 Flash is the new default model** (Z.ai, via Nebius Token Factory):
  1M context at $0.15/$0.50 per M, against Kimi K3's $3.00/$15.00. On a measured
  Codex turn, $0.0129 versus $0.1200. Kimi K3 remains one `--model` away.
  Existing installs keep whatever model they last used; the new default applies
  to fresh ones.

### Fixed

- GLM 5.3 Flash leaked its chain-of-thought into replies. At
  `reasoning_effort: "none"` - the relay's default, chosen for speed - the model
  still reasons but does not route it to `reasoning_content`, emitting the whole
  chain into `content` ending in a stray `</think>`. Effort is now floored per
  model; `low` is both clean and cheaper here (11 reasoning tokens versus 27).

## 0.14.3 - 2026-08-27

### Added

- `nconnect chatgpt off` (also `codex off`, `restore`, or bare
  `nconnect off`) disables the relay-managed `~/.codex/config.toml` and
  restores your previous profile. The managed config is shared by ChatGPT
  Desktop and the Codex CLI, so disabling from either fixes both. `--restore`
  still works.
- `NCONNECT_REASONING_HISTORY=off|interleaved|full` controls how much of
  previous turns' reasoning is replayed. On a long session that is a large and
  growing share of input tokens. Default stays `full`, so upgrading changes
  nothing.

### Fixed

- Harnesses that write no persistent config now refuse `off`/`restore` with a
  clear error. Previously the verb was forwarded to the harness as a prompt -
  `nconnect codex off` launched Codex with "off" as the task.
- Disabling when nothing is managed is a friendly no-op rather than a
  missing-backup error.

## 0.14.2 - 2026-08-27

### Fixed

- `nconnect usage` counts sessions that are still running. It required an end
  timestamp, and ChatGPT Desktop registers without a pid so it never ends while
  the app is open - its spend was permanently invisible.
- Session cost survives a daemon restart. Proxied sessions only persisted cost
  at exit, so a restart lost whatever was in flight. Cost is now flushed after
  each response and for every live session on shutdown.
- A dead-pid session is closed out with its recorded spend instead of `$0.0000`,
  which used to overwrite real totals rather than merely fail to save them.
- Spawned harnesses are attributed to their model in `usage`. Model ids were
  persisted only for proxied sessions, so every Pi/Prime/Hermes/DeepSeek/Grok
  session was filed under "unknown".

## 0.14.1 - 2026-08-18

### Fixed

- The interactive launcher lists all eight harnesses. It enumerated five by
  hand, so Hermes, DeepSeek and Grok shipped with wrappers and docs but never
  appeared in the menu. It now derives from the harness registry.

## 0.14.0 - 2026-08-17

### Added

- **Cost metering for the spawned harnesses** (`NCONNECT_METER=1`, opt-in).
  Pi, Prime, Hermes, DeepSeek and Grok hold the API key and call Nebius
  directly, so none of the proxied path reached them: no per-turn cost, no model
  fallback, no circuit breaker, no retries. They can now route through the
  daemon, which also keeps the real Nebius key out of the harness - it only ever
  sees a local session token. If the daemon is unreachable the launcher says so
  and connects directly.
- Codex durable memory (`/v1/memories/trace_summarize`). The endpoint used to
  404, so Codex retained nothing between sessions.
- `NCONNECT_CACHE_READ_RATIO` to price cached input tokens.

### Changed

- Cached input tokens are billed at the full input rate rather than zero.
  **Reported costs will rise** - the spend is unchanged, the accounting was
  wrong. Nebius serves cached prompts but publishes no cached price, so zero was
  an under-report; on a long agentic session most input tokens are cache hits.

### Fixed

- Ctrl-C now prints the session cost and releases the session. Several harnesses
  have no other way to exit, so a run ended with no cost line and the session
  sat registered until the daemon reaped it - the tokens looked free.
