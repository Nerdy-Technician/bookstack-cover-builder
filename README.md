# Cover Builder for BookStack

[![CI](https://github.com/Nerdy-Technician/bookstack-cover-builder/actions/workflows/ci.yml/badge.svg)](https://github.com/Nerdy-Technician/bookstack-cover-builder/actions/workflows/ci.yml)
[![Latest release](https://img.shields.io/github/v/release/Nerdy-Technician/bookstack-cover-builder)](https://github.com/Nerdy-Technician/bookstack-cover-builder/releases/latest)
[![BookStack](https://img.shields.io/badge/BookStack-theme%20module-0288D1)](https://www.bookstackapp.com/)
[![License: MIT](https://img.shields.io/badge/license-MIT-green)](LICENSE)

Design book and shelf covers inside [BookStack](https://www.bookstackapp.com/) with a layer editor.
Pick from about 13,000 icons, brand logos and emoji, fetch a company's logo from its website, add
text and shapes, and save the result as the cover in one click.

It installs as a BookStack **theme module**, so BookStack itself isn't modified.

- [Quick start](#quick-start)
- [Features](#features)
- [Install](#install) · [Update](#update) · [Uninstall](#uninstall)
- [Using it](#using-it)
- [Privacy and security](#privacy-and-security)
- [Troubleshooting](#troubleshooting)
- [Development](#development)
- [Credits](#credits)

## Quick start

On the machine that runs BookStack:

```bash
curl -fsSL https://raw.githubusercontent.com/Nerdy-Technician/bookstack-cover-builder/main/install.sh -o install.sh
less install.sh   # have a look first
bash install.sh
```

The installer finds your BookStack (Docker or bare metal), asks before it changes anything, and tells you
where to click when it's done: **Covers** in the BookStack header.

## Features

### The editor

- **Layers**: icons, brand logos, emoji, uploaded images, text and shapes. Drag to move, corners to resize,
  the top handle to rotate. Reorder, hide, lock, rename, duplicate and delete them.
- **Multi-select**: Shift-click or drag a box to select several layers, then move, align, space evenly,
  copy or delete them together.
- **Snapping and alignment**: edges and centres snap to other layers, the cover margins and the area
  BookStack actually shows. One-click align left, centre, right, top, middle or bottom.
- **Edit text on the cover**: double-click to type in place. Nine fonts, weight, size, alignment,
  automatic contrast colour, letter spacing, line height, uppercase, outline, and a highlight box or pill.
- **Images**: rounded corners or a circle crop, flip, brightness, contrast, saturation, invert, or
  recolour to a single colour.
- **Undo and redo**, copy and paste between covers, and keyboard shortcuts (press <kbd>?</kbd> in the editor).
- **Previews at BookStack's real sizes and crops** (book card, list and phone list), plus a guide showing
  what each one hides.

### Icons and logos

| Source | What you get |
| --- | --- |
| [Dashboard Icons](https://github.com/homarr-labs/dashboard-icons) | ~4,800 self-hosted and homelab app icons |
| [selfh.st Icons](https://github.com/selfhst/icons) | ~3,200 icons with light and dark variants |
| [Simple Icons](https://simpleicons.org/) | ~3,500 brand logos, added in each brand's colour |
| Emoji | ~1,900 emoji with categories and skin tones, drawn as Twemoji, OpenMoji or your system's emoji |
| Logo from website | Any company's logo, fetched from its domain, for commercial tools no library carries (quick picks for common IT/MSP tools) |
| Upload | Your own PNG, JPG, WebP, SVG or GIF, as a layer or a background photo |

Search one source or all of them, browse every icon A to Z, and get suggestions based on the book's
name and tags. Recently used icons come first.

### Backgrounds

- Gradient (two or three colours), glow, conic, mesh or solid.
- 18 patterns: dots, grid, plus signs, diagonal lines, stripes, waves, zigzag, hexagons, triangles,
  isometric, circuit, topographic, rings, sunburst, sparkles, confetti, bubbles and an emoji wallpaper.
  Each has colour, scale and strength controls.
- Overlays: a bottom shade (for readable text), vignette and grain.
- 24 presets, a colour generated for each shelf (so books on the same shelf can match), a background
  photo with darken and blur, and a **Surprise me** button.

### Working with many books

- **Covers page**: see which books and shelves have covers, search and filter, group by shelf.
- **One by one**: work through everything without a cover; each save links to the next one.
- **Apply a design to others**: select books (or pick them in the editor) and each gets the same design
  with its own name and, optionally, its own emoji.
- **Templates**: six built-in starting layouts, plus shared templates anyone with edit rights can save.
  Text containing `{name}` becomes each book's name.
- **Designs are saved with the cover**, so Redesign reopens the layers from any browser.

## Install

### Requirements

- A BookStack version with theme modules (it has the `bookstack:install-module` command). Tested on v26.12.
- An active theme (`APP_THEME`). The installer can set one up for you.

### With the installer (recommended)

```bash
curl -fsSL https://raw.githubusercontent.com/Nerdy-Technician/bookstack-cover-builder/main/install.sh -o install.sh
bash install.sh
```

What it does:

1. Looks for BookStack in running **Docker** containers (any image with "bookstack" in its name, e.g.
   LinuxServer.io or solidnerd) and in common **bare-metal** folders like `/var/www/bookstack`.
2. Lists everything it found and asks which to use: one, several, or all. If it finds nothing, you can
   type a container name or folder.
3. For each one, checks the BookStack version and theme, and offers to enable a theme (`APP_THEME=custom`)
   if there isn't one.
4. Downloads the release and runs BookStack's own `bookstack:install-module` as the user BookStack runs as.
   If Cover Builder is already installed, it offers to replace it and backs up the old copy first.

Options:

| Option | Does |
| --- | --- |
| `--version v1.5.0` | Install a specific release instead of the latest |
| `--zip ./cover-builder.zip` | Install from a local zip |
| `--dry-run` | Show what it would do without changing anything |
| `--yes` | Don't ask for confirmation (needed when there's no terminal) |
| `--uninstall` | Remove the module |

### With BookStack's command

```bash
php artisan bookstack:install-module https://github.com/Nerdy-Technician/bookstack-cover-builder/releases/download/v1.5.0/cover-builder-v1.5.0.zip
```

With Docker, run it inside the container. For the LinuxServer.io image:

```bash
docker exec -it -u abc bookstack php /app/www/artisan bookstack:install-module <zip URL>
```

If you don't have a theme yet, BookStack offers to create one; then set `APP_THEME=<folder>` in your
environment and restart.

### By hand

Download a release zip and extract it into `themes/<your theme>/modules/cover-builder/`.

## Update

Run the installer again and choose **Replace**. It backs up the current copy first. Your shared templates
and saved designs live outside the module folder, so they're kept.

## Uninstall

```bash
bash install.sh --uninstall
```

Or delete `themes/<your theme>/modules/cover-builder/`. Covers you've saved stay on your books and shelves.
Delete `themes/<your theme>/cover-builder-data/` as well to remove templates, saved designs and cached logos.

## Using it

- **Covers** in the header opens the Covers page.
- Each book and shelf page has a **Cover** section in its sidebar. Admins can move or hide it in
  BookStack's layout settings.
- Or go straight to `/covers/book/<id>` or `/covers/bookshelf/<id>`.

Only people who can edit a book or shelf can change its cover. Saving or deleting shared templates needs
permission to edit all books or all shelves, or the admin "manage app settings" permission.

Covers are exported at 1024×512 and BookStack stores them at 512×256. Book cards show a wide strip of
the middle and phone lists a near-square middle, so keep key details central. The editor's
**Show what's visible** guide marks exactly what's hidden.

## Privacy and security

- **Third-party requests from your browser**: while the editor is open, it loads icon lists and icons from
  jsDelivr and, if you pick one of the extra fonts, fonts from Google Fonts. Nothing is loaded from them
  anywhere else in BookStack. The saved cover is a plain PNG stored by BookStack.
- **Logo from website** runs on your BookStack server. It requests the company's home page, web manifest
  and icon files, then falls back to Google's and DuckDuckGo's favicon services (so they see which domain
  was looked up). It's locked down:
  - only people who can edit books or shelves can use it
  - only public HTTPS addresses on port 443 are contacted; private and internal addresses are refused,
    including after redirects, and each request is pinned to the checked address
  - downloads are capped at 2 MB, only images are accepted, and results are cached for 30 days in
    `themes/<your theme>/cover-builder-data/logos/`
  - fetched SVGs are served with a strict Content-Security-Policy so they can't run scripts
- **Storage**: shared templates, saved designs and cached logos are stored in
  `themes/<your theme>/cover-builder-data/`.
- Logos and brand icons are trademarks of their owners. Use them in line with each brand's guidelines.

Found a security problem? Please open a private
[security advisory](https://github.com/Nerdy-Technician/bookstack-cover-builder/security/advisories/new)
rather than a public issue.

## Troubleshooting

| Problem | Fix |
| --- | --- |
| No **Covers** link or Cover section | Check a theme is active (`APP_THEME`) and the module is in `themes/<theme>/modules/`. Your account also needs permission to edit books or shelves. |
| The installer finds nothing | Pass the container name or folder when it asks, or make sure Docker is running and you can use it (`docker ps`). |
| "This BookStack is too old for theme modules" | Update BookStack to a version with `bookstack:install-module`. |
| Icons don't load in the editor | Your browser needs to reach `cdn.jsdelivr.net`. |
| "One of the images can't be exported" | That image's server doesn't allow cross-site use. Use another icon, or upload a copy. |
| Logo from website finds nothing | Try the company's main domain (e.g. `ninjaone.com`), or upload the logo. |

## Development

The module is plain PHP, Blade and JavaScript with no build step:

```
bookstack-module.json   module name, description and version
functions.php           routes, permissions, logo fetcher, view blocks
views/cover-builder/    editor, Covers page, header link and sidebar block
assets/editor.js        the editor (canvas, layers, icon libraries)
assets/editor.css       editor styles
install.sh              installer
scripts/check-module.sh manifest and changelog check (used by CI)
```

- **CI** (`.github/workflows/ci.yml`) runs on every push and pull request: PHP syntax on 8.2, 8.3 and 8.4,
  a JavaScript syntax check, the manifest check, ShellCheck on the installer, and a secret scan.
- **Releases** (`.github/workflows/release.yml`): bump `version` in `bookstack-module.json`, add a
  `## x.y.z` section to `CHANGELOG.md`, then push a `vx.y.z` tag. The workflow checks they match, builds
  `cover-builder-vx.y.z.zip` and publishes the release with notes from the changelog.

Issues and pull requests are welcome.

## Credits

- Icons: [Dashboard Icons](https://github.com/homarr-labs/dashboard-icons) by homarr-labs,
  [selfh.st Icons](https://github.com/selfhst/icons) and [Simple Icons](https://simpleicons.org/).
  Check their licences for how you may use them.
- Emoji: names and keywords from [Emojibase](https://emojibase.dev/) (MIT). Images from
  [Twemoji](https://github.com/jdecked/twemoji) (graphics CC BY 4.0) and [OpenMoji](https://openmoji.org/)
  (CC BY-SA 4.0).
- Fonts: [Google Fonts](https://fonts.google.com/).

## Licence

MIT. See [LICENSE](LICENSE).
