# Cover Builder for BookStack

Design book and shelf covers inside [BookStack](https://www.bookstackapp.com/) with a layer editor.
Pick icons from **Dashboard Icons** or **selfh.st Icons**, upload your own images, add text, shapes
and emoji, and save the result as the cover in one click.

It's a BookStack **theme module**, so it installs with one command and doesn't modify BookStack itself.

## Features

- **Layer editor**: icons, uploaded images, text, shapes and emoji. Drag to move, corner handles to
  resize, top handle to rotate. Edges and centres snap to other layers, the cover margins and the square thumbnail area.
- **Multi-select**: Shift-click or drag a box to select several layers, then move, align, space evenly,
  duplicate, copy or delete them together.
- **Edit text on the cover**: double-click text to type in place.
- **Live previews** of the cover as a book card and as the square list thumbnail.
- **Layers panel**: reorder, hide, lock, rename, duplicate, delete, and copy/paste between covers.
- **Align** layers to the cover's edges or centre in one click.
- **Icon libraries**: about 4,800 [Dashboard Icons](https://github.com/homarr-labs/dashboard-icons),
  3,200 [selfh.st Icons](https://github.com/selfhst/icons) (with light/dark variants) and 3,500 brand logos from
  [Simple Icons](https://simpleicons.org/) in each brand's colour. Search one library or all of them, or browse
  every icon A to Z. Recently used icons and icons matching the book's name and tags are shown first.
- **Emoji**: every emoji, searchable with categories and skin tones. Add as many as you like, drawn as
  Twemoji, OpenMoji or your system's emoji.
- **Logo from website**: for commercial tools no library carries, type the company's domain and BookStack
  fetches its logo. Quick picks for common IT/MSP tools.
- **Covers page**: see which books and shelves have covers, search and filter, group by shelf, work through
  the ones without a cover one by one, or select several and give them the same design.
- **Your own images**: upload or drag a PNG, JPG, WebP, SVG or GIF onto the canvas, as a layer or as a
  background photo (with darken and blur). Round the corners or crop to a circle, flip, and adjust
  brightness, contrast, saturation or invert.
- **Text**: nine fonts, weight, size, alignment, colour (or automatic contrast), letter spacing, line height,
  uppercase, outline, and a highlight box or pill.
- **Shapes**: rectangle, rounded rectangle, circle, pill and line with fill, opacity and border.
- **Backgrounds**: gradient (two or three colours), glow, conic, mesh or solid; 18 patterns from dots and
  hexagons to topographic lines, confetti and an emoji wallpaper, with colour and scale; overlays for a
  bottom shade, vignette and grain; 24 presets plus a colour for each shelf, and a Surprise me button.
- **Templates**: six built-in starting layouts, plus shared templates anyone with edit rights can save and
  reuse. Text containing `{name}` becomes each book's name.
- **Use a design on other books or shelves**: tick the ones you want (same-shelf books are listed first) and
  each gets its own name and, optionally, its own emoji.
- **Designs are saved with the cover**, so Redesign reopens the layers from any browser.
- **Undo and redo** (Ctrl+Z / Ctrl+Shift+Z), keyboard nudging, Delete, Ctrl+D to duplicate, Ctrl+C / Ctrl+V,
  Ctrl+A. Press ? in the editor for the full list.
- **Save as cover** through BookStack's own cover handling (it appears in the audit log like any edit),
  or **Download PNG**.
- Previews at BookStack's real sizes and crops (book card, list and phone list), plus a guide showing what
  each one hides, so key details stay visible.

## Requirements

- A BookStack version with **theme modules** (tested on v26.12).
- A theme set with `APP_THEME` (see below if you don't use one yet).

## Install

### 1. Make sure a theme is active

If you already have `APP_THEME` set in your `.env`, skip this step. Otherwise create an empty theme folder
and enable it:

```bash
mkdir -p themes/custom
echo "APP_THEME=custom" >> .env
```

For Docker images, `themes/` is inside the persistent config volume (for example `/config/www/themes`
in the LinuxServer.io image).

### 2. Install the module

```bash
php artisan bookstack:install-module https://github.com/Nerdy-Technician/bookstack-cover-builder/archive/refs/tags/v1.4.1.zip
```

With Docker, run it inside the container, for example:

```bash
docker exec -it bookstack php /app/www/artisan bookstack:install-module https://github.com/Nerdy-Technician/bookstack-cover-builder/archive/refs/tags/v1.4.1.zip
```

Or copy this repository's files into `themes/<your theme>/modules/cover-builder/` by hand.

## Use

- **Covers** in the header opens a list of every book and shelf you can edit.
- Each book and shelf page has a **Cover** section in its sidebar with a **Design a cover** link.
  Admins can move or hide it in BookStack's layout settings.
- Or go straight to `/covers/book/<id>` or `/covers/bookshelf/<id>`.

Only people allowed to edit a book or shelf can change its cover. Saving or deleting shared templates
needs permission to edit all books or all shelves, or the admin "manage app settings" permission.

## Good to know

- **Third-party requests**: while the editor is open, your browser loads icon lists and icons from
  jsDelivr and, if you pick one of the extra fonts, fonts from Google Fonts. Nothing is loaded from
  them anywhere else in BookStack. The saved cover is a plain PNG stored by BookStack.
- **Logo from website** runs on your BookStack server: it requests the company's home page, web manifest
  and icon files, then falls back to Google's and DuckDuckGo's favicon services. Only people who can edit
  books or shelves can use it. It only contacts public HTTPS addresses (private and internal addresses are
  refused, including after redirects), downloads at most 2 MB, accepts only images and caches results for
  30 days in `themes/<your theme>/cover-builder-data/logos/`. Fetched SVGs are served with a strict
  Content-Security-Policy so they can't run scripts.
- Logos and brand icons are trademarks of their owners; use them in line with each brand's guidelines.
- **Cover size**: covers are exported at 1024×512 and BookStack stores them at 512×256.
- **Shared templates and saved designs** are stored in `themes/<your theme>/cover-builder-data/`, outside
  the module folder, so updating the module keeps them.
- **Your work in progress** is kept in your browser per book, so you can leave and come back.

## Update

Run the install command again with the new version's URL, then remove the old module folder from
`themes/<your theme>/modules/`. Templates are kept.

## Uninstall

Delete `themes/<your theme>/modules/cover-builder/`. Covers you saved stay on your books and shelves.
Delete `themes/<your theme>/cover-builder-data/` as well to remove shared templates and saved designs.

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
