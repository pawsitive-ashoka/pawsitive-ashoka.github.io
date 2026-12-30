# Maintaining Pawsitive

A practical reference for day-to-day maintenance. For architecture details, see `CLAUDE.md`.

---

## Quick Start

```bash
# Clone and serve locally
git clone https://github.com/pawsitive-ashoka/pawsitive-ashoka.github.io.git
cd pawsitive-ashoka.github.io
npm run dev

# Open http://localhost:4321 in your browser
```

---

## Look and Feel

The whole site shares one look: flat colour bands, very large condensed headings, cut-out dogs and thick black rules.

| To change | Edit |
|-----------|------|
| Colours, headings, menu, footer, buttons, cards, pop-ups | `styles/main.css` (colours are named at the top) |
| Menu and footer links | `index.html` (one menu and one footer for every page) |
| Text of a page | `pages/<page>.html` |
| A department's colour and dog | `pages/departments.html` and `DEPT_LOOK` in `js/app.js` (keep them the same) |
| Dogs in the line-up on Meet the Dogs | `pages/dogs.html` (names must match the dog's `name` exactly) |

There is no dark mode: some pages (In Memoriam, Gallery) are always dark.

---

## Homepage

The homepage is a story that plays as you scroll: morning at the top, night at the bottom.

| To change | Edit |
|-----------|------|
| Text, numbers and which dogs appear | `pages/home.html` |
| Photos | `public/home/` (dogs are cut-outs with a transparent background) |
| Layout | `styles/story.css` |
| How things move | `js/story.js` |

- **The names and the count update by themselves** from `public/dogs/content/`. Locally, run `node .github/scripts/rebuild-manifests.js` after adding a dog.
- **Dogs shown on the page are picked by hand.** `data-dog` must match the dog's `name` exactly, because clicking them opens that profile. If a featured dog moves to In Memoriam, swap them out here too.
- **Every desktop shows the same picture.** Above 760px, sizes and positions in the story use `--x`, 1% of a 16:10 frame that fits the screen, and `--edge`, its left and right margin. Use them instead of `vw` or `px` when you add something, or it will drift on large and ultrawide screens. They are under "Desktop" in `styles/story.css`.
- **To make a scene slower or faster,** change its height under "live" or "Desktop" in `styles/story.css`. Taller is slower. The opening and the dog walk are set in `vw`, so they feel the same on wide and narrow screens.
- Visitors with Reduce Motion turned on get the same page without the scrolling effects. Check both when you change the layout.

---

## Team Page

The team page (`pages/team.html`) is a year-by-year archive. Each year lives in `public/team/YYYY-YY/`.

### Structure

```
public/team/
├── years.json                  # registry of available years
├── team.jpeg                   # hero photo
├── 2026-27/                    # current year
│   ├── manifest.json           # flat departments (core only, no leadership)
│   ├── leadership/
│   │   ├── manifest.json       # sections: presidents & secretaries + department heads
│   │   ├── content/*.md        # one markdown file per leader
│   │   └── images/             # leader photos
│   ├── core/
│   │   ├── manifest.json       # flat members list
│   │   ├── content/*.md        # one markdown file per core member
│   │   └── images/             # core member photos
│   └── images/                 # shared photos referenced by manifest
└── 2025-26/                    # archived year (same structure)
```

### Adding a Team Member

1. **Add their photo** to the appropriate `images/` folder (e.g., `public/team/2026-27/leadership/images/`)
2. **Create a markdown file** in `content/` with frontmatter:

```markdown
---
name: Jane Doe
role: HoD · Events
section: department heads
batch: UG'2025
spirit_dog: Coco
image: public/team/2026-27/leadership/images/jane-doe.jpg
order: 10
---
Jane's bio goes here...
```

**Frontmatter fields:**
| Field | Required | Notes |
|-------|----------|-------|
| `name` | Yes | Full name |
| `role` | Yes | e.g., "President", "HoD · Finance", "Secretary" |
| `section` | Yes | `"presidents & secretaries"` or `"department heads"` |
| `batch` | Yes | e.g., "UG'2025" |
| `spirit_dog` | No | Name of their Ashoka dog |
| `image` | Yes | Path relative to repo root |
| `image2`–`image4` | No | Additional photos for popup gallery |
| `order` | Yes | Sort order within the section |

3. **Run the manifest rebuild:**
```bash
node .github/scripts/rebuild-manifests.js
```

4. **Commit and push** — deploy happens automatically.

### Adding a New Year

1. **Create the folder structure:**
```bash
mkdir -p public/team/2027-28/leadership/{content,images}
mkdir -p public/team/2027-28/core/{content,images}
```

2. **Update `public/team/years.json`:**
```json
{
  "current": "2027-28",
  "years": [
    { "id": "2027-28", "label": "2027–28" },
    { "id": "2026-27", "label": "2026–27" },
    { "id": "2025-26", "label": "2025–26" }
  ]
}
```

3. **Add member content files** (see "Adding a Team Member" above)

4. **Rebuild manifests:**
```bash
node .github/scripts/rebuild-manifests.js
```

### Archiving the Current Year

When a new year starts:

1. Rename the current folder: `public/team/2026-27/` → `public/team/2027-28/`
2. Update `years.json` with the new current year
3. Create a fresh `public/team/2027-28/` with the new team data

### Image Guidelines

- **Format:** JPG preferred, WebP acceptable
- **Size:** 800–1200px wide is ideal
- **Naming:** lowercase, hyphenated (e.g., `shaurya-taneja.jpg`)
- **Location:** Put images in the year-specific folder, not shared across years
- **Cloudinary:** Images are synced automatically at deploy. Local copies serve as fallbacks.

---

## Dog Profiles

Dog profiles live in `public/dogs/content/*.md`.

### Adding a Dog

1. **Add the photo** to `public/dogs/images/`
2. **Create a markdown file:**

```markdown
---
name: Coco
breed: Indie
age: 3 months
location: Near Gate 2
status: Vaccinated, Sterilized
image: public/dogs/images/coco.jpg
order: 7
---
Coco is a playful indie who hangs around Gate 2...
```

3. **Rebuild the manifest:**
```bash
node .github/scripts/rebuild-manifests.js
```

---

## Memorial

Memorial entries live in `public/memorial/content/*.md`. Same format as dog profiles.

---

## Gallery

Gallery images go directly in `public/gallery/`.

- Images are auto-detected by the rebuild script
- Videos (MP4, MOV, WebM) are also supported
- The manifest is rebuilt at deploy time. It also records each file's width and height, so the page can keep the right space before a photo loads
- The page shows small copies (320, 480 or 640px wide) made by Cloudinary, and a 1600px one when a photo is opened. The widths are at the top of `js/gallery.js`
- Videos show their first frame and download only when played

A photo has to be on Cloudinary too, in the `gallery` folder under the same name. If it isn't, the page uses the full-size file from `public/gallery/`, which is much slower.

---

## Fundraiser

The donate page can show a progress bar and a volunteer leaderboard. The totals come from a Google Sheet, so finance can update them without touching the code. UPI payments are not detected automatically: someone has to log each one.

With no sheet connected, the live site shows nothing and `npm run dev` shows the sample data in `public/fundraiser/sample.csv`.

### Setting Up the Sheet

1. Create a Google Sheet with two tabs, `Log` and `Public`.
2. **`Log`** is private. Add one row per payment, with headers in row 1: `date`, `amount`, `volunteer`, `donor`.
3. **`Public`** holds only what the site shows, in columns A and B:

| A | B |
|---|---|
| `title` | Winter vaccination drive |
| `goal` | 100000 |
| `raised` | `=SUM(Log!B2:B)` |
| `backers` | `=COUNTUNIQUE(Log!D2:D)` |
| `ends` | 2027-02-28 |
| `volunteer` | `amount` |
| Volunteer name | `=SUMIF(Log!C:C, A7, Log!B:B)` |

Add one row per volunteer below the `volunteer` row and copy the formula down. Names must be spelled the same way in both tabs.

- Amounts can be `100000`, `1,00,000` or `₹1,00,000`, but not `1 lakh`.
- Format the `ends` cell as plain text and write it as `YYYY-MM-DD`. Other formats are ignored.
- `goal` and `raised` are required. `title`, `backers` and `ends` are optional.
- Volunteers with a total of 0 are not listed.

### Connecting It

1. In the sheet, go to **File → Share → Publish to web**.
2. Pick the **`Public`** tab and **Comma-separated values (.csv)**. Never pick "Entire Document": that would publish the donor log.
3. Paste the link into `sheetCsvUrl` in `public/fundraiser/config.json`, then check it with `npm run dev` before pushing.

Published sheets can take a few minutes to refresh. To remove the section, set `sheetCsvUrl` back to `""` and push.

---

## Privacy Policy and Terms

The pages are `pages/privacy.html` and `pages/terms.html`, linked from the footer and reachable at `/#privacy` and `/#terms`. Their styles are under "legal" in `styles/story.css`.

Update the privacy policy, and the date at the top, whenever the site starts collecting something new or loads from a new service (for example analytics or Razorpay). Update the terms if the way donations are collected or refunded changes.

---

## Deploy Pipeline

Push to `main` triggers `.github/workflows/deploy.yml`:

1. `rebuild-manifests.js` — regenerates all `manifest.json` files
2. `sync-images.js` — downloads Cloudinary images as local fallbacks (4-min timeout, non-fatal)
3. Uploads artifact to GitHub Pages

**Important:** GitHub Pages must be set to **"GitHub Actions"** source in Settings → Pages.

### Rebuilding Manifests Locally

```bash
node .github/scripts/rebuild-manifests.js
```

This regenerates:
- `public/dogs/manifest.json`
- `public/memorial/manifest.json`
- `public/team/*/leadership/manifest.json` (for each year)
- `public/team/*/core/manifest.json` (for each year)
- `public/gallery/manifest.json`

---

## Common Tasks

### Updating a Bio

Edit the `.md` file in the appropriate `content/` folder. No manifest change needed — the content is fetched at runtime.

### Swapping a Photo

Replace the image file in the `images/` folder. Keep the same filename to avoid updating frontmatter.

### Removing a Member

Delete their `.md` file and run `node .github/scripts/rebuild-manifests.js`.

### Fixing a Broken Image

1. Check the `image` path in the markdown frontmatter
2. Verify the file exists at that path
3. If using Cloudinary, check the URL is correct

---

## Troubleshooting

### "Couldn't load team data" error

- Check that `manifest.json` exists in the year folder
- Open browser DevTools → Network tab to see if fetch requests are failing
- Run `node .github/scripts/rebuild-manifests.js` to regenerate manifests

### Images not showing

- Verify the image path in frontmatter matches the actual file location
- Check that the image file isn't corrupted
- Cloudinary images: check the URL is accessible

### Deploy failed

- Check the Actions tab in GitHub for error logs
- Ensure `rebuild-manifests.js` runs without errors locally
- Verify GitHub Pages is set to "GitHub Actions" source

### Popup card not appearing

- Check that the member's `.md` file has valid frontmatter
- The popup only opens for people with a bio or a `spirit_dog` in their `.md` file

---

## File Reference

| File | Purpose |
|------|---------|
| `pages/team.html` | Team page HTML structure |
| `js/team.js` | All team rendering logic |
| `styles/main.css` | Styles for the whole site, page by page |
| `styles/story.css` | Styles for the homepage story and the privacy and terms pages |
| `public/team/years.json` | Year registry |
| `js/fundraiser.js` | Fundraiser progress and leaderboard |
| `public/fundraiser/config.json` | Link to the fundraiser sheet |
| `.github/scripts/rebuild-manifests.js` | Manifest rebuild script |
| `.github/workflows/deploy.yml` | Deploy pipeline |
