# AI News

An aggregator of AI news and trending AI repositories on GitHub, in English and Russian. 30 sources: AI company blogs, tech media, developer communities and Habr. The site is static and lives on GitHub Pages. It is filled by an agent running on **Claude Code with your subscription**, no Anthropic API key needed.

```
GitHub Actions cron (daily) → node collect.mjs → claude -p (subscription) → docs/data.json → GitHub Pages
```

## How it works

1. `collect.mjs` (Node 20+, no dependencies) fetches the sources in `config.json`: RSS/Atom, Hacker News, HF Daily Papers and pages without RSS (Anthropic, Meta AI). It also searches GitHub for AI repositories in nine categories (AI coding, agent plugins and skills, metaframeworks, token and inference optimization, agents, workflows, models, media generation, trading and investing): new in the last 30 days and popular. New ones need at least 20 stars and 3 forks: hundreds of stars without forks are usually bought, and such repositories often carry malware. Forks can be bought too, so new ones are also [checked for malware](#malware-check).
2. New items go to `claude -p`. Claude keeps what is about AI, sets the topic and importance, translates into Russian and English, and writes the daily digest and search tags: keywords and synonyms in both languages.
3. The result is written to `docs/data.json`, which the site reads. `state.json` keeps track of what has been processed.
4. `docs/index.html` is the site: the digest; news with filters by source, topic and period; repositories with a category filter; search by meaning in either language (`docs/search.js`): a query for "voiceover" also finds an article about text-to-speech, and a Russian query finds English articles; unread items highlighted on every tab, with read marks kept in the visitor's browser and, after an optional Google sign-in, shared between their devices ([below](#read-marks-on-several-devices)); an EN / RU switch for the interface and the content together, which starts in the browser's language.
5. `mcp.mjs` is an MCP server over the same data, so Claude Code can answer "what's new in AI today?" ([below](#mcp-server)).

Claude runs without tools, MCP servers, hooks or plugins (`--tools "" --safe-mode --strict-mcp-config`), so feed text is only data to it. `ANTHROPIC_API_KEY` and `ANTHROPIC_AUTH_TOKEN` are removed from the environment: calls always go through the subscription.

## Malware check

A new repository gets on the site only after a check. The collector copies it without a checkout, so nothing from it is unpacked or run, and searches the files for what such traps are made of: a download that starts a hidden program, decoded text that is run, code pushed off the screen by spaces, an archive with a password. Updaters, installers and tests are made of the same parts, so Claude judges the lines found. What it takes for a trap stays off the site; the reason is in the run's log and in `state.json`. A repository is checked again after every push.

The check catches known tricks and proves nothing: read the code before you run anything from the list. To check a repository by hand:

```bash
node collect.mjs --check owner/name
```

To keep a repository or everything of its owner off the site, add `owner/name` or `owner` to `blockedRepos` in `config.json`.

## Running locally

You need Node 20+, git and Claude Code signed in to an account with a subscription (`claude`, then `/login`).

```bash
node collect.mjs
```

```bash
python3 -m http.server -d docs 8000
```

The site opens at http://localhost:8000. Claude processes up to 300 new items per run; the rest arrive in the next runs. Parser and search self-check: `node collect.mjs --test`.

Without `GITHUB_TOKEN`, GitHub search allows 10 requests a minute and each category needs two, so the collector pauses between them. With a token it is faster: `GITHUB_TOKEN=$(gh auth token) node collect.mjs`.

## MCP server

`mcp.mjs` (Node 20+, no dependencies) gives Claude Code and other MCP clients three tools:

- `digest` — the top stories of the last 24 hours with their sources;
- `news` — news from the last 7 days: search, or the most important first; filters by topic and period;
- `repos` — trending AI repositories: search, or the most starred first; filters by category, new or popular.

Answers are in English: items in other languages come with their English translation. It reads the published `data.json` from GitHub Pages, so answers stay fresh without `git pull`, and falls back to the local `docs/data.json` when offline. A fork points it at its own site with `AI_NEWS_URL`.

Claude Code picks it up in this project from `.mcp.json`. To use it in every project:

```bash
claude mcp add --scope user ai-news -- node /path/to/ai-news/mcp.mjs
```

Self-check: `node mcp.mjs --test`.

## Publishing to GitHub Pages

1. Push the project to a GitHub repository.
2. Get a subscription token. It needs a Pro, Max, Team or Enterprise plan; the token is valid for a year:
   ```bash
   claude setup-token
   ```
3. Settings → Secrets and variables → Actions → **New repository secret**, named `CLAUDE_CODE_OAUTH_TOKEN`.
4. Settings → Pages → Source: **GitHub Actions**.
5. Actions → collect → **Run workflow**. After that, collection and deployment run by themselves once a day.

Your account's default model is used. Set another one with the repository variable `CLAUDE_MODEL`, for example `sonnet`.

## Read marks on several devices

The site has no server, so read marks stay in the browser. To let visitors share them between their devices, connect a free Firebase project: visitors then get a "Sign in with Google" button, and `docs/sync.js` keeps their marks in Firestore. Without it the site works as before, with no button.

1. Create a project in the [Firebase console](https://console.firebase.google.com/). The free Spark plan is enough and needs no card.
2. Authentication → Sign-in method → enable **Google**. Then Authentication → Settings → Authorized domains → add your site's domain, for example `sasha95.github.io`.
3. Firestore Database → create a database in production mode → Rules → paste `firestore.rules` and publish. The rules let everyone read and write only their own marks.
4. Project settings → Your apps → add a web app and copy its `firebaseConfig` into `FIREBASE` in `docs/sync.js`. These values are public by design; they are not a secret.

Firestore gets one document per signed-in visitor, with the ids of read items; Firebase Authentication keeps their Google name, email and picture. Visitors who don't sign in never contact Firebase. A fork needs its own project, or `FIREBASE = null` to turn sign-in off: this site's project accepts sign-ins only from its own domain.

## Whose subscription is used

- Site visitors don't call Claude: they read the ready-made `data.json`, so their number doesn't affect usage.
- The token owner's subscription is used, and only by scheduled runs: usually 3–4 `claude -p` calls per run, more when a lot of new items have piled up.
- A fork runs on its own subscription: secrets aren't copied to forks, so the fork owner adds their own `CLAUDE_CODE_OAUTH_TOKEN`.
- Visitors' subscriptions can't be used through the site ("sign in with Claude"): Anthropic doesn't allow third-party apps to sign in through claude.ai or to make requests on behalf of other people's subscriptions.

Anthropic documents the `claude setup-token` token for CI and scripts. Still, subscriptions are meant for ordinary personal use, and for services and products Anthropic offers API keys. Details: [Legal and compliance](https://code.claude.com/docs/en/legal-and-compliance), [Authentication](https://code.claude.com/docs/en/authentication).

## Configuration

Everything is in `config.json`:

- `langs` — languages of translations, the digest and search tags. The site's interface strings for each language are in `UI` in `docs/index.html`.
- `blockedRepos` — repositories (`owner/name`) and owners that never get on the site.
- `sources` — news sources. `group`: `company`, `media`, `community` or `ru`. Types:
  - no `type` — RSS or Atom at `url`. With `"pages": N` a WordPress feed is also read at `?paged=2..N`: for feeds whose first page holds less than a day of posts. A feed should cover more than a day, since runs are daily and GitHub may start them hours late;
  - `"type": "page"` — a page without RSS. On the first run the links on it are remembered; after that every new link counts as news. Works only if the links are in the page's HTML (no JS rendering);
  - `"type": "hn"` with `minPoints` — Hacker News; `"type": "hf"` with `top` — Hugging Face Daily Papers.
- `repoCategories` — repository categories: name → GitHub topics joined with `OR`. GitHub search allows at most 5 `OR`s, that is up to 6 topics.

## Limitations

- Reddit and VentureBeat block automated requests, so they aren't included.
- GitHub disables cron in public repositories after 60 days without activity. If that happens, enable the workflow in the Actions tab.
