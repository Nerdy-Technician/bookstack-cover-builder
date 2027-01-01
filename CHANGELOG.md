# Changelog

## 1.5.0

- **Installer** (`install.sh`): finds BookStack in Docker containers and bare-metal folders, lets you pick one,
  several or all, enables a theme if needed, and installs or updates the module with BookStack's own command.
  Backs up the previous copy, and supports `--dry-run`, `--yes`, `--version`, `--zip` and `--uninstall`.
- **GitHub Actions**: CI (PHP syntax on 8.2-8.4, JavaScript syntax, manifest and changelog check, ShellCheck,
  secret scan) and an automatic release that builds `cover-builder-vX.Y.Z.zip` from a version tag.
- **README** rewritten: quick start, feature overview, install options, update and uninstall, privacy and
  security, troubleshooting and development notes.

## 1.4.3

- Covers page: the selection checkbox now sits beside each name instead of on the cover, so it never hides
  badges or text in a cover's corners.

## 1.4.2

- Covers page: bigger tiles so detailed covers stay readable, the selection checkbox moved to the top-right
  and only shows on hover (always on touch screens, or once you start selecting), a Design/Redesign label on
  hover, and a clearer "Open book" / "Open shelf" link.

## 1.4.1

- **Previews match BookStack**: the book card, list view and phone list previews now use BookStack's real sizes
  and crops (book cards show a wide 340×140 strip, lists 140×76, phones 80×76), with a roomier layout.
- **Show what's visible** replaces the square guide: it shades what book cards cut off and outlines the area
  phone lists show. Snapping uses the same edges.
- Built-in starting layouts sit inside the visible area.

## 1.4.0

- **Emoji are now an icon library**: all ~1,900 emoji, searchable by name and keyword, with categories and
  skin tones. Click as many as you like; each becomes its own layer (or replaces the selected emoji).
- **Emoji styles**: draw emoji as Twemoji or OpenMoji images so covers look the same on every computer,
  or use the system emoji font.
- **Backgrounds**:
  - New styles: conic and mesh gradients, and a third colour for gradients.
  - 12 new patterns: plus signs, stripes, zigzag, hexagons, triangles, isometric, topographic, rings,
    sunburst, sparkles, confetti and emoji wallpaper.
  - Pattern colour (automatic, white, black or custom) and scale.
  - Overlays: bottom shade for readable text, vignette and grain.
  - 24 colour presets (up from 12), now with three colours each, and a **Surprise me** button.

## 1.3.0

- **Covers page rebuilt**: coverage summary for books and shelves, search, filter (with/without a cover),
  sort, group books by shelf, generated placeholders, and a run through everything without a cover
  where each saved cover links to the next.
- **Select several books** on the Covers page, design one and apply the same design to the rest
  (they arrive pre-ticked in the editor).
- **Brand logos**: about 3,500 brand icons from Simple Icons, added in each brand's own colour.
- **Logo from website**: type a company's domain to fetch its logo on the server, for commercial tools
  no icon library carries. Quick picks for common IT/MSP tools.
- **All sources** tab searches every icon library at once.
- **Show all icons** lists every icon A to Z, loading more as you scroll.

## 1.2.0

- **Multi-select**: Shift-click, or drag a box on empty space, to select several layers. Move them together,
  align them to each other or to the cover, space them evenly, set opacity, duplicate, copy or delete.
  Ctrl+A selects everything.
- **Edit text on the cover**: double-click text (or press Enter) to type in place.
- **Live previews** of how the cover will look as a book card and as the square list thumbnail.
- **Image adjustments**: brightness, contrast, saturation and invert.
- **Smarter snapping**: edges and centres snap to other layers, the cover margins and the thumbnail area.
  Alignment, snapping and box selection use the visible width of text.
- **Recently used icons** appear first in the icon library.
- **Rename layers** by double-clicking their name.
- **Keyboard shortcuts** list (the Shortcuts button, or press ?).

## 1.1.0

- The editable design is saved with the cover, so **Redesign** reopens your layers from any browser.
  The Templates tab also offers the last saved design.
- **Use this design on other books or shelves**: pick from a list (same-shelf books first); each gets its
  own name, and optionally its own emoji, and is saved as its cover.
- **Suggested icons** from the book's name and tags appear first in the icon library.
- **Align** any layer to the cover's left, centre, right, top, middle or bottom. Text aligns by its visible width.
- **Copy and paste layers**, including between covers (Ctrl+C / Ctrl+V).
- Images: **corner rounding** (up to a circle crop) and **flip** horizontal/vertical.
- Text: **outline** and a **highlight** box or pill behind it.

## 1.0.0

First release.

- Layer editor with icons, uploaded images, text, shapes and emoji: move, resize, rotate, snapping guides.
- Layers panel with reorder, hide, lock, duplicate and delete.
- Dashboard Icons and selfh.st Icons search, including light/dark variants.
- Backgrounds: gradient, glow or solid, patterns, shelf colour presets, background photo with darken and blur.
- Nine fonts with weight, size, alignment, automatic contrast colour, spacing and line height.
- Built-in starting layouts and shared templates with a `{name}` placeholder.
- Undo/redo and keyboard shortcuts.
- Save as book or shelf cover, or download the PNG.
- Covers list, header link and a Cover section on book and shelf pages.
