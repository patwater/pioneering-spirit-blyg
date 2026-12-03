# Pioneering Spirit, as a blyg

This repository runs [Pioneering Spirit](https://pioneeringspirit.xyz) as a [Blygger](https://github.com/blygger/blygger-spec) blyg at [blyg.pioneeringspirit.xyz](https://blyg.pioneeringspirit.xyz), on Cloudflare. It replaces the earlier Paragraph-to-blyg sync. The blyg is the home of new writing, and the Paragraph archive becomes a corpus to write in dialogue with. The Paragraph site itself stays at the apex, pioneeringspirit.xyz, so every old post stays online at its original address.

## How the pieces fit

```
                    blyg.pioneeringspirit.xyz  (one Cloudflare Worker)
  ┌──────────────────────────────────────────────────────────────────────────┐
  │  /  /f/{id}/  /t/{id}/  feed.xml  blyg.json  items/…   public blyg        │
  │  /studio  /api                                         private editor     │
  │  /{old-slug}/  /paragraph/                             static archive     │
  └──────────────────────────────────────────────────────────────────────────┘
        ▲                 ▲                          ▲
        │ D1 + R2         │ browser, phone,          │ built from corpus/paragraph
        │ (posts, media)  │ or `npm run blyg`        │ at deploy time
```

- `worker/` is a verbatim copy of a [Blygger Studio](https://github.com/blygger/blygger-studio) release (pinned in `upstream.json`). It provides the public blyg, the private **studio** editor at `/studio` (a React app that is compiled when you install), the documented owner API at `/api`, subscriptions to other blygs, transclusion, and TK (AI) generation. It is never edited here, so upgrades are a clean overwrite.
- `server-ext/` is the Worker's entry point: a thin wrapper that adds the owner API Blygger Desktop needs (bearer-token auth for the older Windows port, JSON reads, reading list, read-state sync, and translation of the legacy write routes that Studio 0.9 removed), redirects the retired workers.dev address, and hands everything else to `worker/` unchanged. See `server-ext/README.md`.
- `wrangler.jsonc` holds everything specific to this deployment: the root mount, the `blyg.pioneeringspirit.xyz` custom domain, the database, the media bucket, and the static archive.
- `blyg.settings.json` holds the site identity and the AI style prompt as code.
- `corpus/` is the library you write in dialogue with: the Paragraph export, *A New California Dream*, Stag Hunt, and anything else.
- `drafts/` holds pieces drafted in this repo, including sessions with Claude, which `npm run blyg` pushes to the studio.
- `tools/` holds the CLI, the Paragraph exporter, the archive builder, and the upgrade script.

## One-time setup

You need Node 22 or newer, a Cloudflare account, and the `pioneeringspirit.xyz` zone on Cloudflare. If the domain's nameservers currently point elsewhere, add the site to Cloudflare first and switch the nameservers at your registrar; Cloudflare imports the existing DNS records, so Paragraph keeps working in the meantime.

### 1. Install

```bash
npm install          # installs the root tooling and worker/, and builds the studio app
npm test             # the Studio suite (850+ tests) and the server-ext tests should pass
```

### 2. Provision Cloudflare

```bash
npx wrangler login
npx wrangler whoami                                   # copy your account id
npx wrangler d1 create pioneering-spirit-blyg         # copy the database_id it prints
npx wrangler r2 bucket create pioneering-spirit-blyg-media
```

Paste the account id and the database id over the two `REPLACE_WITH_…` placeholders in `wrangler.jsonc`, then create the schema:

```bash
npm run migrate
```

### 3. Set the secrets

Wrangler prompts for each value, so nothing lands in your shell history or in a file.

```bash
npx wrangler secret put OWNER_PASSWORD    # your studio login password
npx wrangler secret put COOKIE_SECRET     # any long random string
npx wrangler secret put AI_PROVIDER_KEY   # an Anthropic API key; optional, enables [TK] generation
npx wrangler secret put BLYG_OWNER_TOKEN  # optional; only the older Windows port signs in with it
```

You can set the same secrets in the Cloudflare dashboard under the Worker's **Settings → Variables and Secrets**, as type **Secret**.

### 4. Attach the domain and push your settings

The blyg lives at `blyg.pioneeringspirit.xyz`, and the apex `pioneeringspirit.xyz` stays on Paragraph. The `routes` block in `wrangler.jsonc` attaches the subdomain as a Worker custom domain, which creates its DNS record and certificate on the first deploy. That address is also the blyg's identity: it is `site_url` in `blyg.settings.json`, and it goes into the manifest, every item document, and every Webmention. Choose it once and keep it, because subscribers and other blygs' quotes refer to it.

1. **Export everything from Paragraph.** Run the *Export Paragraph archive* action from the Actions tab (or `npm run export-paragraph` locally) and commit `corpus/paragraph/`. Separately, export your **email subscriber list** from Paragraph's dashboard, because a blyg has no newsletter of its own (see "Email subscribers" below).
2. **Deploy.** Push to `main` (or run `npm run deploy`). The deploy attaches `blyg.pioneeringspirit.xyz`, builds the archive, and applies any new migrations.
3. **Log in and push your settings.** Run `npm run blyg -- settings`, which logs in and sets the address, title, author, and bio. The studio is at https://blyg.pioneeringspirit.xyz/studio.
4. **Check it.** https://blyg.pioneeringspirit.xyz/blyg.json should name `https://blyg.pioneeringspirit.xyz/` as its `site`, and its `generator` shows the running studio version.

The archive the deploy builds is served on the blyg too, at `https://blyg.pioneeringspirit.xyz/<slug>/` and `https://blyg.pioneeringspirit.xyz/paragraph/`, with each page naming its original `pioneeringspirit.xyz` address as canonical. If you later retire Paragraph and point the apex at this Worker as well, add `{ "pattern": "pioneeringspirit.xyz", "custom_domain": true }` to `routes` after detaching the domain from Paragraph, and the old links will keep resolving at their original addresses. The blyg's own identity stays on the subdomain either way.

The Worker also answers at https://pioneering-spirit-blyg.patrickatwater.workers.dev, but only `/api` and `/studio` are served there. Every public page at that address answers with a permanent redirect to the same path on `blyg.pioneeringspirit.xyz` (`REDIRECT_FROM_HOST` and `CANONICAL_ORIGIN` in `wrangler.jsonc`, `server-ext/src/redirect.ts`). A blyg's identity is the address its pages are fetched from, so while both addresses served the blyg, other blygs and the blygger.com directory saw two blygs with the same item ids. To check a deploy, use the branch preview URL that Workers Builds posts on each pull request.

### 5. Deploys

Cloudflare Workers Builds deploys this repo on every push to `main`. The project's build settings are:

| Setting | Value |
|---|---|
| Build command | `npm run build-archive` |
| Deploy command | `npx wrangler d1 migrations apply pioneering-spirit-blyg --remote && npx wrangler deploy` |
| Preview command | `npx wrangler versions upload` |
| Build variable | `NODE_VERSION` = `22` |

Posts themselves never need a deploy, because they live in the database.

## Writing

There are three ways to write, and they all edit the same studio drafts.

**The browser studio** at `/studio` works on a laptop or a phone. It has a fragment composer, a thread editor with a `![[` picker for transclusion, a Generate button for `[TK]` scopes, version notes, pins, and the reading view for your subscriptions.

**Drafting in this repo** is the path for longer pieces and for writing with Claude, where the whole corpus is in context. A draft is a Markdown file with front matter, and the CLI moves it to and from the studio:

```bash
npm run blyg -- new drafts/2026-10-aqueduct-commons.md
npm run blyg -- quote corpus/book/03-aqueduct.md --from "The aqueduct was never" --publish
npm run blyg -- find aqueduct                      # ids to transclude with ![[id]]
npm run blyg -- push drafts/2026-10-aqueduct-commons.md
npm run blyg -- generate drafts/2026-10-aqueduct-commons.md
npm run blyg -- publish drafts/2026-10-aqueduct-commons.md --note "first version"
npm run blyg -- pull drafts/2026-10-aqueduct-commons.md   # after editing in the browser
npm run blyg -- status
```

Set `BLYG_PASSWORD` in your environment to skip the password prompt. `CLAUDE.md` explains the authoring grammar and the drafting workflow in detail, and it tells Claude never to publish unless you ask.

**Blygger Desktop** is a fast native app by Aneesh Sathe that puts your reading list and your drafts in one window. Its Windows port lives in its own repository; see "The desktop app" below.

### The authoring grammar in brief

| You write | What happens |
|---|---|
| `![[id]]` alone on a line in a thread | The published thread bakes in a snapshot of that item, with provenance. |
| `[TK]instruction[/TK]` | Generate fills it with AI prose in your configured style; publish strips the instruction and discloses the span as machine-generated. |
| `[TK]… ![[id]] …[/TK]` | That fragment is a source the generator draws on, disclosed in provenance but not quoted. |

Fragments are capped at 1,000 characters and cannot transclude. Threads have no cap.

## Using the protocol well

A few habits make the most of what Blygger offers for this kind of writing.

- **Let fragments carry the ideas.** A fragment is a complete, quotable thought. When the load-bearing passages of an essay are fragments, each one can be transcluded into later threads, reused as a TK source, and quoted by other people's blygs. Your book and archive become a commonplace book of such fragments, one deliberate quotation at a time.
- **Treat threads as living essays.** Every edit publishes a new version and resurfaces in the feed as the latest rollup, so a thread can grow over months. Use version notes to say what changed.
- **Pin what should be citable.** A pin promises to serve one version forever, so reserve it for states worth citing, such as a finished chapter or a policy argument you expect others to quote.
- **Subscribe and respond.** The studio can subscribe to other blygs and plain RSS feeds (for example the Protocol Institute and Venkatesh Rao's blygs) and triage what arrives into private hoppers. A *stub* is the response gesture: your own thread that quotes theirs and notifies them by Webmention.
- **Publish a blogroll and public hoppers.** Choosing subscriptions to show in `blogroll.opml`, and making a hopper public as a curated page, are the protocol's discovery tools, and they suit water-policy reading lists well.

## Email subscribers

Paragraph readers who subscribed by email will not follow new writing on the blyg automatically. The simplest bridge is an RSS-to-email service (Buttondown, Kit, and Mailchimp all offer one) pointed at `https://blyg.pioneeringspirit.xyz/feed.xml`, seeded with the subscriber list you exported. Because the feed announces every new version, you may want the service to send a digest rather than one email per update.

## The desktop app

Blygger Desktop, Aneesh Sathe's native reading-and-writing app, is ported to Windows in its own repository, [patwater/burrow-blyg-windows-](https://github.com/patwater/burrow-blyg-windows-). It reads the blygs and RSS feeds you subscribe to, lets you quote, stub, and follow what you read, and writes and publishes to this blyg, all in one window. Download it from that repository's Releases page; its `WINDOWS.md` covers installing and connecting it.

**Connecting it.** Set the `BLYG_OWNER_TOKEN` secret (step 3), then enter your blyg's address and that token in the app's **Connect your blyg** screen. The app talks to this blyg through the owner API in `server-ext/`.

**Burrow** (Aneesh's own app, on Windows and macOS) is the client to use now. It needs no extension and no `BLYG_OWNER_TOKEN`, because it speaks the studio's own API. Burrow 0.16 and later speak only API contract 5, which means studio 0.49.12 or later, and older Burrows cannot sync with this blyg, so keep Burrow current alongside the studio. Choose **Sign in with the browser** in Burrow, or paste an API token made in Studio → More → Client access. `server-ext/` passes those tokens to the studio untouched. Do not give Burrow the `BLYG_OWNER_TOKEN`, because that token gets the old Desktop shapes.

**The older Windows port can no longer save posts.** Studio 0.49.8 and 0.49.9 made every item write name the revision it was made against and moved the API to camelCase fields, and the port's legacy writes, which `server-ext/src/compat.ts` rewrites, carry neither. It can still read through `server-ext/`. Use Burrow instead.

**Testing the pair.** Aneesh's end-to-end suite drives the real client against two local copies of this Worker, which is the best check that the app and `server-ext/` still agree. Run it from a checkout of the app, pointing it at this repository:

```bash
cd burrow-blyg-windows- && BLYG_WORKER_DIR=../pioneering-spirit-blyg bash scripts/e2e-local.sh
```

## Burrow in the browser

Burrow's web app is served at https://blyg.pioneeringspirit.xyz/burrow/, beside `/studio` and `/api`. Open it in a browser where you are signed in to the studio and it shows your own posts and reading list, marked **Live**; signed out, it offers **Sign in at Studio**. On a phone, open the same address and use Share → Add to Home Screen (iOS) or Install app (Android). It needs no token, because it uses your studio session.

**What you are trusting.** The studio's session cookie covers the whole host, so code at `/burrow/` can do anything you can do in the studio. The files are a release of [aneeshsathe/blygger-desktop](https://github.com/aneeshsathe/blygger-desktop), checked against its signed `SHA256SUMS` before they are committed. Every request the app makes goes through one function (`static/burrow/net.js`, `call`) that refuses anything but a same-origin `/api/` path, and it loads nothing from other hosts.

**How it is served.** The release's `burrow/` folder is committed as `static/burrow/`, and `static/_headers` makes `/burrow/sw.js` revalidate so updates reach installed copies. `npm run build-archive` copies `static/` into `archive-site/`, which `wrangler.jsonc` serves as static assets, so no Worker code is involved.

**Updating.** Follow steps 1 and 2 of Burrow's [self-hosting guide](https://aneeshsathe.github.io/blygger-desktop/web-self-host.html) to download the new `Burrow-web-<version>.zip` and verify its signature and checksum, then replace the folder whole and deploy:

```bash
rm -rf static/burrow && unzip -q Burrow-web-<version>.zip -d static
```

A Burrow web build refuses a studio whose private API contract is newer than it knows, so update it alongside the studio when a release moves the contract to a new major version.

**Removing.** Delete `static/burrow/` and the `/burrow/sw.js` lines in `static/_headers`, then deploy.

## Keeping Blygger Studio current

```bash
npm run upgrade-worker          # the newest vX.Y.Z release; or: npm run upgrade-worker -- <tag>
git diff --stat worker          # read migration and config changes closely
npm install && npm test         # install rebuilds the studio app
npm run migrate                 # only if worker/migrations gained files
npm run deploy
```

Some releases add a one-time data step that runs after the migrations and before the deploy, and their entry in `worker/CHANGELOG.md` says so. Studio 0.49.10's is `npm run repair-import-dates`, which normalizes the dates stored on imported items. It is safe to run more than once, but it reads every imported item, so it is not part of the regular deploy command: those reads count against D1's daily limit on the free plan.

The script follows release tags rather than the tip of `main`, because Studio's own update notice compares against its releases. It checks the fetched release before it deletes anything in `worker/`, and it records the new tag and commit in `upstream.json`. Each release states its migrations and any `/api` changes in `worker/CHANGELOG.md`; read those before deploying, because `server-ext/compat.ts` only translates the routes that 0.9 removed.

The studio app is compiled when `worker/` is installed, so a fresh `npm install` is what produces it. `npm run dev` and `npm run deploy` rebuild it first. A bare `wrangler deploy` does not, and with a stale `worker/build/` it would ship the old studio without any error.

## Local development

```bash
printf 'OWNER_PASSWORD=dev\nCOOKIE_SECRET=dev-secret\nBLYG_OWNER_TOKEN=dev-token\n' > .dev.vars
npm run migrate:local
npm run dev                                       # http://localhost:8787
BLYG_URL=http://localhost:8787 BLYG_PASSWORD=dev npm run blyg -- status
```

## Escape hatch

The whole public surface is static by design. The upstream `worker/scripts/export.ts` writes a byte-identical copy of the blyg to plain files, so the site can move to any static host if Cloudflare ever stops being the right home.
