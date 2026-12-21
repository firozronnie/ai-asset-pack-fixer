<p align="center"><img src="logo.svg" width="96" alt="PackFix logo"></p>

# PackFix — AI Asset Pack Fixer

**Drop a whole pack of AI-generated sprites/icons. Get back a clean, game-ready ZIP.**
Runs 100% in your browser — no install, no upload, no account. Works on phone too.

![Before / after](docs/demo.svg)

## The problem

Ask an AI image model for a "transparent PNG sprite" and you usually get:

- a **fake checkerboard painted into the image** (not real transparency),
- random sizes (1024×1024 here, 731×913 there),
- messy file names (`ChatGPT Image Dec 21, 2026, 03_14 PM.png`),
- white/grey fringe around the edges,
- huge empty margins around the actual subject.

Fixing that one image at a time in an editor is slow. Fixing a pack of 40 is miserable.

## What PackFix does

Drop the whole pack at once and PackFix, for every image:

1. **Removes the fake background** — flood-fill from the borders through checkerboard/flat
   background pixels, clears enclosed checker holes, and fades bright fringe pixels.
2. **Trims** empty margins to the real subject.
3. **Resizes to an exact size** — 128 / 256 / 512 / 1024 (contain-pad or cover-crop),
   or keeps the trimmed original.
4. **Renames cleanly** — `My Cool Cat!!.png` → `my-cool-cat.png`, duplicates de-duped.
5. Shows a **before/after preview** for every image so you can check before downloading.

Then one click downloads a ZIP with:

- every fixed PNG,
- `sprite-sheet.png` + `sprite-sheet.json` (frame map) — optional,
- `contact-sheet.png` (labelled overview of the pack) — optional,
- `LICENSE-NOTES.txt` (a reminder to check your AI tool's terms before selling).

## Use it

- **Online:** open `index.html` from this repo with any static host
  (GitHub Pages: *Settings → Pages → Deploy from branch `main` / root*), or
- **Offline:** download this repo and open `index.html` in any browser. That's it —
  one HTML file, zero dependencies, no build step.

Your images never leave your device. There is no server.

## How the background removal works

No AI model, no network: border flood-fill through pixels that look like a drawn
checkerboard (bright, low saturation) or match a corner colour, then a pass for
enclosed checker regions, then fringe fading. It assumes the subject has a darker
or more saturated outline than the background — true for most sprites/icons.
It is **not** a general photo background remover; for photos use a segmentation tool.

## Development

Everything is in `index.html`. The pure core functions (checker detection,
background removal, trim bounds, slugify, ZIP writer) sit between
`/* ==== CORE ==== */` markers and are unit-tested in Node:

```bash
node test/core.test.js
```

## License

MIT — see [LICENSE](LICENSE). PackFix only cleans your images; rights to the
original artwork stay with whoever created it.
