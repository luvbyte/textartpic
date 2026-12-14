# 🎨 TEAT — ASCII Image Text Renderer (Web)

Turn any image into **colorful ASCII-based text art**, right in your browser.
No Python, no install, no server — open `index.html` (or serve/deploy the folder)
and drop in an image.

![Output](images/alya.jpeg)

## 🚀 Features

- **Three rendering modes**
  - `color-text` — your text, colored by the image pixels
  - `density` — brightness-driven glyph ramp (` .:-=+*#%@` by default)
  - `blocks` — smooth shading with block characters (` ░▒▓█`)
- **Live preview** — every control re-render instantly
- Drag & drop, file picker, or paste (Ctrl+V) an image; sample photo included
- Automatic grid / font sizing, or force columns, rows, and font size
- Gamma, pre-brighten, brightness, **contrast & saturation** controls
- Color modes: image colors, **single ink color**, or **sepia**
- Custom glyph ramps with **preset packs** (classic / detailed / dots / minimal, block shades & bars), custom font file (`.ttf/.otf/.woff`), bold toggle, **invert-ramp** toggle
- Text repeat with optional separator, row/column flow, cell padding — **spaces are kept exactly as typed**
- Cell underlay (soft fill), grayscale, invert, downsampling filter choice
- **Rotate / flip** the source image (90° steps, mirrors, reset)
- Background color picker or transparent (PNG) export, optional **export frame**
- Preview toggle between **result and original** image
- Export **PNG/JPG** at 1×–3× upscale, copy the result to the clipboard, or **copy/download it as plain text (`.txt`)**
- 🎲 **Surprise me** — randomize all settings for a serendipitous look

Everything runs locally with the Canvas API — images never leave your device.

## 🛠 Usage

Just open the site and:

1. Drop an image (or click **Sample photo**)
2. Pick a mode and tweak the controls (left panel)
3. Click **Download text art**

To run it locally with a static server (recommended, so the sample photo works):

```bash
npx serve .          # or any static file server
# then open the printed URL
```

Deploy anywhere static hosting works (GitHub Pages, Netlify, Vercel, …) —
the project is just `index.html` + `style.css` + `app.js` + the sample image — plain HTML/CSS/JS, no framework, no build step.

## 📜 License

MIT License — feel free to modify and use in your projects.

---

✨ Author: luvbyte 😁 · Version 2.0 (web)
