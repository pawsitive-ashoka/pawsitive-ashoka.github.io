# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Development commands

```bash
# Local dev server (serves the static site on :4321)
npm run dev

# Direct static server
python3 -m http.server 8765
```

**Local dev setup:**
```bash
npm run dev                         # serves the static site locally
```
`npm run dev` serves the site locally with the same static assets as GitHub Pages.

## Deploy pipeline

Push to `main` → `.github/workflows/deploy.yml`:
1. `rebuild-manifests.js` — regenerates `public/*/manifest.json` files (all gitignored)
2. `sync-images.js` — downloads Cloudinary images as local fallbacks (non-fatal, 4-min timeout)
3. Uploads artifact to GitHub Pages (Actions-based deployment — NOT branch deploy)

**Critical:** GitHub Pages must be set to **"GitHub Actions"** source (not "Deploy from a branch") in repo Settings → Pages.

## Architecture

**Static site** — vanilla JS, no build step, no framework. Each page is a separate HTML file in `pages/` that loads scripts from `js/`.

**Content data flow:**
- Dog profiles, team members, memorial entries: Markdown files with YAML frontmatter in `public/*/content/*.md`
- Department pages: JSON files in `public/departments/*.json`
- Gallery: images in `public/gallery/`, manifest at `public/gallery/manifest.json` (generated at deploy, with each file's display size in `sizes`). `gallery.js` adds tiles in batches to the shortest column, so tiles are not in photo order in the DOM: find one by `data-photo`
- The JS files (`dogs.js`, `team.js`, etc.) fetch these files at runtime via `fetch()`

**Homepage:** `pages/home.html` is a scroll-driven story, styled by `styles/story.css` (scoped to `.story`) and driven by `js/story.js`. `showPage()` starts and stops it. The page scrolls natively; never take over the wheel or cap the speed (tried, felt awful). Pinned scenes are drawn from `y` in `story.js`, which glides after the scroll position by time, not by frame. The dogs rest at each stop (`steps()`); keep that. Only `measure()` reads layout, on resize. Don't add CSS `view()` animations or per-frame layout reads there. Above 760px, size things with `--x` and `--edge` (a centred 16:10 frame), not `vw`. Dog names come from `names` in `public/dogs/manifest.json`; `showDog(name)` in `dogs.js` opens a profile from any page.

**Design:** `styles/main.css` holds the tokens, menu, footer, shared pieces (`.top` page header, `.rows`, `.cards`, `.btn`) and one block per page; `styles/story.css` adds the homepage story and the legal pages. One palette, no dark mode. The menu and footer live once in `index.html`. Keep all movement inside the `prefers-reduced-motion:no-preference` block, and check `calmMotion.matches` before animating from a script.

**Shared utilities in `js/app.js`** (loaded on every page):
- `parseFrontmatter(raw)` — YAML frontmatter parser used by `dogs.js`, `team.js`, `memoriam.js`
- `esc(s)` — HTML attribute escaper
- `openProfile(items, at, describe)` — full-size profile dialog with Previous/Next, used for dogs, memorials and team
- `glide(kind, update, from, to)` — runs a change as a view transition: `page` for page changes, `photo` for a picture growing out of its card (styles under "movement" in `main.css`)
- `arrive(elements)` — brings freshly loaded cards in one after another
- `initials(name)` — placeholder for a missing photo
- `DEPT_LOOK` — each department's colour and dog

**Image hosting:** Cloudinary (primary). Local fallbacks in `public/*/images/` downloaded by `sync-images.js` at deploy time.

## Key constraints
