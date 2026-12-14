"use strict";
/* TEAT — browser port of teat.py. All processing happens locally via Canvas. */

const $ = (id) => document.getElementById(id);
const els = {
  dropzone: $("dropzone"), fileInput: $("fileInput"), sampleBtn: $("sampleBtn"),
  thumb: $("thumb"), fileName: $("fileName"), fileMeta: $("fileMeta"),
  mode: $("mode"), modeColorText: $("modeColorText"), modeDensity: $("modeDensity"), modeBlocks: $("modeBlocks"),
  text: $("text"), repeat: $("repeat"), repeatEnd: $("repeatEnd"), noClean: $("noClean"),
  glyphs: $("glyphs"), blocksGlyphs: $("blocksGlyphs"),
  glyphPreset: $("glyphPreset"), blocksPreset: $("blocksPreset"),
  invertRamp: $("invertRamp"), rampOptions: $("rampOptions"),
  rotateBtn: $("rotateBtn"), flipHBtn: $("flipHBtn"), flipVBtn: $("flipVBtn"), resetOrientBtn: $("resetOrientBtn"),
  contrast: $("contrast"), contrastVal: $("contrastVal"),
  saturation: $("saturation"), saturationVal: $("saturationVal"),
  colorMode: $("colorMode"), inkColor: $("inkColor"), inkWrap: $("inkWrap"),
  frame: $("frame"), frameSize: $("frameSize"), frameSizeVal: $("frameSizeVal"), frameWrap: $("frameWrap"),
  cols: $("cols"), colsNum: $("colsNum"), rows: $("rows"), rowsNum: $("rowsNum"),
  autoRows: $("autoRows"), rowsWrap: $("rowsWrap"),
  fontFamily: $("fontFamily"), fontFile: $("fontFile"), preferBold: $("preferBold"),
  autoFontSize: $("autoFontSize"), fontSize: $("fontSize"), fontSizeVal: $("fontSizeVal"), fontSizeWrap: $("fontSizeWrap"),
  colPad: $("colPad"), colPadVal: $("colPadVal"), rowPad: $("rowPad"), rowPadVal: $("rowPadVal"),
  flow: $("flow"),
  gamma: $("gamma"), gammaVal: $("gammaVal"),
  preBrighten: $("preBrighten"), preBrightenVal: $("preBrightenVal"),
  brightness: $("brightness"), brightnessVal: $("brightnessVal"),
  cellUnderlay: $("cellUnderlay"), cellUnderlayVal: $("cellUnderlayVal"),
  resizeFilter: $("resizeFilter"), invert: $("invert"), grayscale: $("grayscale"),
  background: $("background"), transparentBg: $("transparentBg"),
  exportFormat: $("exportFormat"), upscale: $("upscale"),
  downloadBtn: $("downloadBtn"), copyBtn: $("copyBtn"),
  copyTextBtn: $("copyTextBtn"), downloadTxtBtn: $("downloadTxtBtn"),
  viewToggle: $("viewToggle"), originalPreview: $("originalPreview"),
  randomBtn: $("randomBtn"),
  preview: $("preview"), emptyState: $("emptyState"), stats: $("stats"),
  renderState: $("renderState"), errorBox: $("errorBox"),
};

const GLYPHS = " .:-=+*#%@";
const BLOCKS_GLYPHS = " ░▒▓█";
const FILLER = "/"; // same as teat.py

let sourceImage = null;      // HTMLImageElement | ImageBitmap
let sourceName = "image";
let sourceObjectUrl = null;
let customFontFamily = null; // set after loading a user font file
let renderTimer = null;
let lastGrid = null;         // { cols, rows, fontSize, w, h }
let orientation = { rot: 0, flipH: false, flipV: false };
let orientedCache = null;    // { src, canvas, w, h }
let sourceDims = null;       // { w, h } of the unrotated source
let sourceMetaBase = "";
let showingOriginal = false;

/* ---------- text helpers (ported from teat.py) ---------- */
function cleanText(raw) {
  // Preserve spaces exactly as given: no collapsing, no trimming.
  // Each whitespace char (space, tab, newline, …) becomes one space cell,
  // so leading/multiple/trailing spaces keep their width in the render.
  return String(raw ?? "")
    .normalize("NFKC")
    .replace(/\s/g, " ")
    .replace(/[\p{Cc}\p{Cf}\p{Cs}\p{Co}\p{Cn}]/gu, ""); // strip other control chars
}

function prepareTextStream(text, totalNeeded, { clean = true, repeat = false, repeatEnd = "" } = {}) {
  let t = clean ? cleanText(text) : String(text ?? "");
  if (repeat && t.length > 0) {
    let out = "";
    while (out.length < totalNeeded) out += t + (repeatEnd || "");
    return [...out].slice(0, totalNeeded).join("");
  }
  if (t.length < totalNeeded) t += FILLER.repeat(totalNeeded - t.length);
  return [...t].slice(0, totalNeeded).join("");
}

const hexToRgb = (hex) => {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};
const lerpColor = (bg, fg, t) => bg.map((b, i) => Math.round(b + (fg[i] - b) * t));
const luminance = (r, g, b) => 0.2126 * r + 0.7152 * g + 0.0722 * b;

/* ---------- settings ---------- */
function fontStack() {
  if (customFontFamily) return `"${customFontFamily}", ui-monospace, monospace`;
  return els.fontFamily.value;
}
function fontCss(size) {
  return `${els.preferBold.checked ? "700 " : "400 "}${size}px ${fontStack()}`;
}

function settings() {
  return {
    mode: els.mode.value,
    text: els.text.value,
    repeat: els.repeat.checked,
    repeatEnd: els.repeatEnd.value,
    noClean: els.noClean.checked,
    glyphs: els.glyphs.value || GLYPHS,
    blocksGlyphs: els.blocksGlyphs.value || BLOCKS_GLYPHS,
    cols: clampInt(els.cols.value, 10, 400, 120),
    rows: clampInt(els.rows.value, 10, 400, 90),
    autoRows: els.autoRows.checked,
    autoFontSize: els.autoFontSize.checked,
    fontSize: clampInt(els.fontSize.value, 4, 72, 16),
    colPad: clampInt(els.colPad.value, 0, 10, 0),
    rowPad: clampInt(els.rowPad.value, 0, 10, 0),
    flow: els.flow.value,
    gamma: parseFloat(els.gamma.value) || 1,
    preBrighten: parseFloat(els.preBrighten.value) || 1,
    brightness: parseFloat(els.brightness.value) || 1,
    contrast: parseFloat(els.contrast.value) || 1,
    saturation: els.saturation.value === "" ? 1 : parseFloat(els.saturation.value),
    colorMode: els.colorMode.value,
    inkColor: els.inkColor.value || "#7c8cff",
    invertRamp: els.invertRamp.checked,
    frame: els.frame.checked,
    frameSize: clampInt(els.frameSize.value, 0, 120, 24),
    cellUnderlay: parseFloat(els.cellUnderlay.value) || 0,
    resizeFilter: els.resizeFilter.value,
    invert: els.invert.checked,
    grayscale: els.grayscale.checked,
    background: els.background.value || "#000000",
    transparentBg: els.transparentBg.checked && els.exportFormat.value === "png",
  };
}
function clampInt(v, lo, hi, fallback) {
  const n = parseInt(v, 10);
  return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : fallback;
}

/* ---------- geometry ---------- */
// Measure one monospace cell the way teat.py does (bbox of "M").
function measureCell(ctx, fontSize) {
  ctx.font = fontCss(fontSize);
  const m = ctx.measureText("M");
  const w = Math.max(1, Math.ceil(m.width));
  let h;
  if (m.fontBoundingBoxAscent != null && m.fontBoundingBoxDescent != null) {
    h = Math.max(1, Math.round(m.fontBoundingBoxAscent + m.fontBoundingBoxDescent));
  } else if (m.actualBoundingBoxAscent != null) {
    h = Math.max(1, Math.round(m.actualBoundingBoxAscent + (m.actualBoundingBoxDescent || 0)));
  } else {
    h = Math.max(1, Math.round(fontSize));
  }
  return { w, h };
}

// teat.py: find_optimal_font_size — largest size that fits a ~1600px target width
// (on the web the output size follows the grid, so "auto" targets a readable render).
function autoFontSizeFor(cols, cellRatioW) {
  const targetW = 1600;
  const size = Math.round(targetW / Math.max(1, cols * cellRatioW));
  return Math.min(64, Math.max(6, size));
}

function computeGrid(s, imgW, imgH) {
  const probe = document.createElement("canvas").getContext("2d");
  const unit = measureCell(probe, 100);
  const ratioW = unit.w / 100; // cell width per 1px font size
  const ratioH = unit.h / 100;

  const fontSize = s.autoFontSize ? autoFontSizeFor(s.cols, ratioW) : s.fontSize;
  const cellW = Math.max(1, Math.round(ratioW * fontSize));
  const cellH = Math.max(1, Math.round(ratioH * fontSize));

  const cols = s.cols;
  let rows;
  if (s.autoRows) {
    // Keep the picture's aspect ratio, correcting for tall character cells.
    rows = Math.max(1, Math.round(cols * (imgH / imgW) * (cellW / cellH)));
  } else {
    rows = s.rows;
  }
  return { cols, rows, fontSize, cellW, cellH };
}

/* ---------- orientation (rotate / flip the source before sampling) ---------- */
function orientedDims(w, h) {
  return orientation.rot % 180 === 0 ? { w, h } : { w: h, h: w };
}
function orientationLabel() {
  const bits = [];
  if (orientation.rot) bits.push(`${orientation.rot}°`);
  if (orientation.flipH) bits.push("flip H");
  if (orientation.flipV) bits.push("flip V");
  return bits.length ? ` · ${bits.join(", ")}` : "";
}
function getOrientedSource() {
  if (!sourceImage) return null;
  const sw = sourceImage.naturalWidth || sourceImage.width;
  const sh = sourceImage.naturalHeight || sourceImage.height;
  const { w, h } = orientedDims(sw, sh);
  if (!orientation.rot && !orientation.flipH && !orientation.flipV) return { src: sourceImage, w, h };
  if (orientedCache && orientedCache.source === sourceImage &&
      orientedCache.rot === orientation.rot && orientedCache.flipH === orientation.flipH && orientedCache.flipV === orientation.flipV) {
    return orientedCache;
  }
  const c = document.createElement("canvas");
  c.width = w; c.height = h;
  const ctx = c.getContext("2d");
  ctx.translate(w / 2, h / 2);
  ctx.rotate((orientation.rot * Math.PI) / 180);
  ctx.scale(orientation.flipH ? -1 : 1, orientation.flipV ? -1 : 1);
  ctx.drawImage(sourceImage, -sw / 2, -sh / 2, sw, sh);
  orientedCache = { source: sourceImage, src: c, w, h, rot: orientation.rot, flipH: orientation.flipH, flipV: orientation.flipV };
  return orientedCache;
}
function applyOriginalTransform() {
  els.originalPreview.style.transform =
    `rotate(${orientation.rot}deg) scale(${orientation.flipH ? -1 : 1}, ${orientation.flipV ? -1 : 1})`;
}
function refreshSourceMeta() {
  if (!sourceDims) return;
  const d = orientedDims(sourceDims.w, sourceDims.h);
  const base = sourceMetaBase.replace(/^\d+×\d+px/, `${d.w}×${d.h}px`);
  els.fileMeta.textContent = base.replace(/ · \d+°.*$/, "") + orientationLabel();
}

/* ---------- downsampling + tone (ported from teat.py) ---------- */
function sampleImage(s, cols, rows) {
  const small = document.createElement("canvas");
  small.width = cols; small.height = rows;
  const ctx = small.getContext("2d", { willReadFrequently: true });

  const bg = hexToRgb(s.background);
  ctx.fillStyle = s.transparentBg ? "#000" : `rgb(${bg.join(",")})`;
  ctx.fillRect(0, 0, cols, rows);

  // Canvas has no bicubic/lanczos switch; "high" is its best smoothing.
  if (s.resizeFilter === "nearest") {
    ctx.imageSmoothingEnabled = false;
  } else {
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = s.resizeFilter === "bilinear" ? "medium" : "high";
  }
  ctx.drawImage(getOrientedSource().src, 0, 0, cols, rows);

  const data = ctx.getImageData(0, 0, cols, rows).data; // throws if canvas is tainted
  const gammaInv = s.gamma !== 1 ? 1 / s.gamma : 1;
  const lut = s.gamma === 1 ? null : Array.from({ length: 256 }, (_, i) => Math.round(Math.pow(i / 255, gammaInv) * 255));

  const pixels = new Array(cols * rows);
  for (let i = 0, p = 0; i < data.length; i += 4, p++) {
    let r = data[i], g = data[i + 1], b = data[i + 2];
    // Alpha was composited over the fill above, so channels are already opaque.
    if (s.grayscale) { const l = Math.round(luminance(r, g, b)); r = g = b = l; }
    if (s.preBrighten !== 1) { r *= s.preBrighten; g *= s.preBrighten; b *= s.preBrighten; }
    if (lut) { r = lut[Math.min(255, Math.round(r))]; g = lut[Math.min(255, Math.round(g))]; b = lut[Math.min(255, Math.round(b))]; }
    if (s.invert) { r = 255 - r; g = 255 - g; b = 255 - b; }
    if (s.brightness !== 1) { r *= s.brightness; g *= s.brightness; b *= s.brightness; }
    if (s.contrast !== 1) {
      r = (r - 128) * s.contrast + 128;
      g = (g - 128) * s.contrast + 128;
      b = (b - 128) * s.contrast + 128;
    }
    if (s.saturation !== 1) {
      const l = luminance(r, g, b);
      r = l + (r - l) * s.saturation;
      g = l + (g - l) * s.saturation;
      b = l + (b - l) * s.saturation;
    }
    if (s.colorMode === "single") {
      const l = luminance(r, g, b);
      const ink = hexToRgb(s.inkColor);
      r = (l * ink[0]) / 255; g = (l * ink[1]) / 255; b = (l * ink[2]) / 255;
    } else if (s.colorMode === "sepia") {
      const sr = 0.393 * r + 0.769 * g + 0.189 * b;
      const sg = 0.349 * r + 0.686 * g + 0.168 * b;
      const sb = 0.272 * r + 0.534 * g + 0.131 * b;
      r = sr; g = sg; b = sb;
    }
    pixels[p] = [Math.min(255, Math.max(0, Math.round(r))), Math.min(255, Math.max(0, Math.round(g))), Math.min(255, Math.max(0, Math.round(b)))];
  }
  return pixels;
}

function buildStream(s, cols, rows, pixels) {
  const total = cols * rows;
  if (s.mode === "density" || s.mode === "blocks") {
    const ramp = [...(s.mode === "density" ? s.glyphs : s.blocksGlyphs)];
    if (s.invertRamp) ramp.reverse();
    const n = Math.max(1, ramp.length - 1);
    const out = new Array(total);
    for (let i = 0; i < total; i++) {
      const [r, g, b] = pixels[i];
      out[i] = ramp[Math.round((luminance(r, g, b) / 255) * n)];
    }
    return out.join("");
  }
  const cleaned = s.noClean ? s.text : cleanText(s.text);
  // Spaces-only text is allowed: spaces are kept as given and occupy cells.
  if (cleaned.length === 0) throw new Error("Text is empty — type something" + (s.repeat ? " to repeat." : ", or turn on “Repeat text”."));
  return prepareTextStream(s.text, total, { clean: !s.noClean, repeat: s.repeat, repeatEnd: s.repeatEnd });
}

/* ---------- render (ported from teat.py generate()) ---------- */
function renderTo(canvas, scale = 1) {
  if (!sourceImage) return null;
  const s = settings();
  const oriented = getOrientedSource();
  const grid = computeGrid(s, oriented.w, oriented.h);
  const { cols, rows } = grid;
  const fontSize = Math.max(1, Math.round(grid.fontSize * scale));
  const colPad = Math.round(s.colPad * scale);
  const rowPad = Math.round(s.rowPad * scale);
  const framePx = s.frame ? Math.round(s.frameSize * scale) : 0;

  const pixels = sampleImage(s, cols, rows);
  const stream = [...buildStream(s, cols, rows, pixels)];

  const ctx = canvas.getContext("2d");
  const probe = measureCell(ctx, fontSize);
  const cellW = probe.w, cellH = probe.h;
  const stepX = cellW + colPad, stepY = cellH + rowPad;

  canvas.width = cols * stepX + framePx * 2;
  canvas.height = rows * stepY + framePx * 2;

  const bg = hexToRgb(s.background);
  if (!s.transparentBg) { ctx.fillStyle = s.background; ctx.fillRect(0, 0, canvas.width, canvas.height); }

  ctx.font = fontCss(fontSize);
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";

  for (let ry = 0; ry < rows; ry++) {
    for (let rx = 0; rx < cols; rx++) {
      const idx = s.flow === "row" ? ry * cols + rx : rx * rows + ry;
      if (idx >= stream.length) break;
      const ch = stream[idx];
      const [r, g, b] = pixels[ry * cols + rx];

      if (s.cellUnderlay > 0 && !s.transparentBg) {
        const fill = lerpColor(bg, [r, g, b], s.cellUnderlay);
        ctx.fillStyle = `rgb(${fill.join(",")})`;
        ctx.fillRect(framePx + rx * stepX, framePx + ry * stepY, stepX, stepY);
      } else if (s.cellUnderlay > 0 && s.transparentBg) {
        ctx.fillStyle = `rgba(${r},${g},${b},${s.cellUnderlay})`;
        ctx.fillRect(framePx + rx * stepX, framePx + ry * stepY, stepX, stepY);
      }
      if (ch === " ") continue;
      ctx.fillStyle = `rgb(${r},${g},${b})`;
      ctx.fillText(ch, framePx + rx * stepX + stepX / 2, framePx + ry * stepY + stepY / 2);
    }
  }
  return { cols, rows, fontSize, w: canvas.width, h: canvas.height };
}

function setError(msg) {
  els.errorBox.textContent = msg || "";
  els.errorBox.classList.toggle("hidden", !msg);
}

function scheduleRender() {
  if (!sourceImage) return;
  els.renderState.classList.remove("hidden");
  clearTimeout(renderTimer);
  renderTimer = setTimeout(() => {
    try {
      const r = renderTo(els.preview, 1);
      if (r) {
        lastGrid = r;
        els.preview.classList.toggle("hidden", showingOriginal);
        els.emptyState.classList.add("hidden");
        els.downloadBtn.disabled = false;
        els.copyBtn.disabled = false;
        els.copyTextBtn.disabled = false;
        els.downloadTxtBtn.disabled = false;
        els.stats.textContent = `${r.cols}×${r.rows} grid · font ${r.fontSize}px · ${r.w}×${r.h}px`;
        setError("");
      }
    } catch (e) {
      console.error(e);
      setError(
        e && e.name === "SecurityError"
          ? "This image can't be read by the canvas (usually when the page is opened as a local file). Upload the image with the picker instead, or serve the folder with a static server."
          : "⚠ " + (e.message || e)
      );
    } finally {
      els.renderState.classList.add("hidden");
    }
  }, 120);
}

/* ---------- image loading ---------- */
function setSource(img, name, meta) {
  sourceImage = img;
  sourceName = name || "image";
  orientation = { rot: 0, flipH: false, flipV: false };
  orientedCache = null;
  showingOriginal = false;
  els.viewToggle.textContent = "👁 Original";
  els.originalPreview.classList.add("hidden");
  const w = img.naturalWidth || img.width, h = img.naturalHeight || img.height;
  sourceDims = { w, h };
  sourceMetaBase = meta || `${w}×${h}px`;
  els.fileName.textContent = sourceName;
  refreshSourceMeta();
  if (img.src) els.originalPreview.src = img.src;
  applyOriginalTransform();
  try {
    const url = canvasThumbUrl(img);
    els.thumb.src = url;
    els.thumb.classList.remove("hidden");
  } catch { els.thumb.classList.add("hidden"); }
  scheduleRender();
}
function canvasThumbUrl(img) {
  const c = document.createElement("canvas");
  const scale = Math.min(1, 160 / Math.max(img.naturalWidth || img.width, 1));
  c.width = Math.max(1, Math.round((img.naturalWidth || img.width) * scale));
  c.height = Math.max(1, Math.round((img.naturalHeight || img.height) * scale));
  c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
  return c.toDataURL();
}

function loadFromFile(file) {
  if (!file || !file.type.startsWith("image/")) { setError("Please choose an image file."); return; }
  if (sourceObjectUrl) URL.revokeObjectURL(sourceObjectUrl);
  sourceObjectUrl = URL.createObjectURL(file);
  const img = new Image();
  img.onload = () => setSource(img, file.name, `${img.naturalWidth}×${img.naturalHeight}px · ${(file.size / 1024).toFixed(0)} KB`);
  img.onerror = () => setError("Couldn't load that image file.");
  img.src = sourceObjectUrl;
}

async function loadSample() {
  setError("");
  try {
    const resp = await fetch("images/alya.jpeg");
    if (!resp.ok) throw new Error("sample not found");
    const blob = await resp.blob();
    if (sourceObjectUrl) URL.revokeObjectURL(sourceObjectUrl);
    sourceObjectUrl = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => setSource(img, "alya.jpeg (sample)", `${img.naturalWidth}×${img.naturalHeight}px`);
    img.onerror = () => setError("Couldn't load the sample photo. Try uploading an image instead.");
    img.src = sourceObjectUrl;
  } catch {
    setError("Couldn't load the sample photo (are you opening this as a local file?). Upload any image instead.");
  }
}

/* ---------- export ---------- */
function download() {
  try {
    const scale = clampInt(els.upscale.value, 1, 3, 1);
    const fmt = els.exportFormat.value === "jpeg" ? "image/jpeg" : "image/png";
    const ext = els.exportFormat.value === "jpeg" ? "jpg" : "png";
    const canvas = document.createElement("canvas");
    const r = renderTo(canvas, scale);
    if (!r) return;
    const stem = (sourceName || "image").replace(/\.[^.]+$/, "").replace(/[^\w-]+/g, "_");
    canvas.toBlob((blob) => {
      if (!blob) { setError("Export failed in this browser."); return; }
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = `textart_${stem}_${r.cols}x${r.rows}.${ext}`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    }, fmt, 0.92);
  } catch (e) {
    setError("⚠ " + (e.message || e));
  }
}

async function copyToClipboard() {
  try {
    const canvas = document.createElement("canvas");
    renderTo(canvas, clampInt(els.upscale.value, 1, 3, 1));
    await new Promise((res, rej) => canvas.toBlob(async (b) => {
      try { await navigator.clipboard.write([new ClipboardItem({ "image/png": b })]); res(); }
      catch (err) { rej(err); }
    }, "image/png"));
    els.copyBtn.textContent = "Copied ✓";
    setTimeout(() => { els.copyBtn.textContent = "Copy image to clipboard"; }, 1800);
  } catch {
    setError("Copying images isn't supported here — use Download instead.");
  }
}

/* ---------- plain-text export ---------- */
function getTextArt() {
  if (!sourceImage) return null;
  const s = settings();
  const oriented = getOrientedSource();
  const grid = computeGrid(s, oriented.w, oriented.h);
  const { cols, rows } = grid;
  const pixels = sampleImage(s, cols, rows);
  const stream = [...buildStream(s, cols, rows, pixels)];
  const lines = [];
  for (let ry = 0; ry < rows; ry++) {
    let line = "";
    for (let rx = 0; rx < cols; rx++) {
      const idx = s.flow === "row" ? ry * cols + rx : rx * rows + ry;
      line += stream[idx] ?? " ";
    }
    lines.push(line);
  }
  return { text: lines.join("\n"), cols, rows };
}
function stemName() {
  return (sourceName || "image").replace(/\.[^.]+$/, "").replace(/[^\w-]+/g, "_");
}
async function copyTextArt() {
  try {
    const art = getTextArt();
    if (!art) return;
    await navigator.clipboard.writeText(art.text);
    els.copyTextBtn.textContent = "Copied ✓";
    setTimeout(() => { els.copyTextBtn.textContent = "Copy as plain text"; }, 1800);
  } catch {
    setError("Copying text isn't supported here — use Download .txt instead.");
  }
}
function downloadTxt() {
  try {
    const art = getTextArt();
    if (!art) return;
    const blob = new Blob([art.text], { type: "text/plain;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `textart_${stemName()}_${art.cols}x${art.rows}.txt`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  } catch (e) {
    setError("⚠ " + (e.message || e));
  }
}

/* ---------- preview original/result toggle ---------- */
function toggleView() {
  if (!sourceImage) return;
  showingOriginal = !showingOriginal;
  els.preview.classList.toggle("hidden", showingOriginal);
  els.originalPreview.classList.toggle("hidden", !showingOriginal);
  els.emptyState.classList.add("hidden");
  els.viewToggle.textContent = showingOriginal ? "👁 Result" : "👁 Original";
}

/* ---------- randomize (“Surprise me”) ---------- */
function refreshBadges() {
  const f2 = (el, id) => { $(id).textContent = parseFloat(el.value).toFixed(2); };
  f2(els.gamma, "gammaVal"); f2(els.preBrighten, "preBrightenVal"); f2(els.brightness, "brightnessVal");
  f2(els.contrast, "contrastVal"); f2(els.saturation, "saturationVal"); f2(els.cellUnderlay, "cellUnderlayVal");
  els.fontSizeVal.textContent = els.fontSize.value;
  els.colPadVal.textContent = els.colPad.value;
  els.rowPadVal.textContent = els.rowPad.value;
  els.frameSizeVal.textContent = els.frameSize.value;
  els.colsNum.value = els.cols.value;
  els.rowsNum.value = els.rows.value;
}
function randomize() {
  const rnd = (lo, hi, step = 0.05) => {
    const v = lo + Math.random() * (hi - lo);
    return Math.round(v / step) * step;
  };
  const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
  els.mode.value = pick(["color-text", "color-text", "density", "blocks"]);
  els.text.value = pick(["Hello World", "love", "art", "TEAT", "★ star ★", "hello hello", "colorful"]);
  els.repeat.checked = Math.random() < 0.75;
  els.invertRamp.checked = Math.random() < 0.3;
  els.cols.value = Math.round(rnd(60, 180, 1));
  els.gamma.value = rnd(0.6, 1.4);
  els.preBrighten.value = rnd(0.9, 1.5);
  els.brightness.value = rnd(0.8, 1.3);
  els.contrast.value = rnd(0.8, 1.4);
  els.saturation.value = rnd(0.4, 1.7);
  els.cellUnderlay.value = rnd(0, 0.4);
  els.colorMode.value = pick(["image", "image", "image", "single", "sepia"]);
  els.grayscale.checked = Math.random() < 0.15;
  els.invert.checked = Math.random() < 0.1;
  els.inkWrap.classList.toggle("hidden", els.colorMode.value !== "single");
  refreshBadges();
  syncModeVisibility();
  scheduleRender();
}

/* ---------- UI wiring ---------- */
function syncModeVisibility() {
  const m = els.mode.value;
  els.modeColorText.classList.toggle("hidden", m !== "color-text");
  els.modeDensity.classList.toggle("hidden", m !== "density");
  els.modeBlocks.classList.toggle("hidden", m !== "blocks");
  els.rampOptions.classList.toggle("hidden", m === "color-text");
}
function syncRangePair(range, num) {
  num.value = range.value;
}
function badge(id, el, fmt = (v) => v) { $(id).textContent = fmt(el.value); }

function bindValueBadge(id, el, fmt) { badge(id, el, fmt); el.addEventListener("input", () => badge(id, el, fmt)); }

function wire() {
  els.dropzone.addEventListener("click", () => els.fileInput.click());
  els.dropzone.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); els.fileInput.click(); } });
  els.fileInput.addEventListener("change", () => loadFromFile(els.fileInput.files[0]));
  els.sampleBtn.addEventListener("click", loadSample);

  ["dragenter", "dragover"].forEach((ev) => els.dropzone.addEventListener(ev, (e) => { e.preventDefault(); els.dropzone.classList.add("drop-active"); }));
  ["dragleave", "drop"].forEach((ev) => els.dropzone.addEventListener(ev, (e) => { e.preventDefault(); els.dropzone.classList.remove("drop-active"); }));
  els.dropzone.addEventListener("drop", (e) => loadFromFile(e.dataTransfer.files && e.dataTransfer.files[0]));
  window.addEventListener("dragover", (e) => e.preventDefault());
  window.addEventListener("drop", (e) => e.preventDefault());
  window.addEventListener("paste", (e) => {
    const item = [...(e.clipboardData?.items || [])].find((i) => i.type.startsWith("image/"));
    if (item) loadFromFile(item.getAsFile());
  });

  els.mode.addEventListener("change", () => { syncModeVisibility(); scheduleRender(); });

  document.querySelectorAll("[data-preset]").forEach((btn) => btn.addEventListener("click", () => applyPreset(btn.dataset.preset)));

  const rerender = () => scheduleRender();
  [els.text, els.repeatEnd, els.glyphs, els.blocksGlyphs].forEach((el) => el.addEventListener("input", rerender));
  [els.repeat, els.noClean, els.preferBold, els.invert, els.grayscale, els.flow, els.resizeFilter, els.transparentBg, els.exportFormat, els.upscale, els.invertRamp]
    .forEach((el) => el.addEventListener("change", rerender));

  // Orientation
  const orientChanged = () => { orientedCache = null; refreshSourceMeta(); applyOriginalTransform(); scheduleRender(); };
  els.rotateBtn.addEventListener("click", () => { orientation.rot = (orientation.rot + 90) % 360; orientChanged(); });
  els.flipHBtn.addEventListener("click", () => { orientation.flipH = !orientation.flipH; orientChanged(); });
  els.flipVBtn.addEventListener("click", () => { orientation.flipV = !orientation.flipV; orientChanged(); });
  els.resetOrientBtn.addEventListener("click", () => { orientation = { rot: 0, flipH: false, flipV: false }; orientChanged(); });

  // Glyph ramp presets fill the ramp inputs
  els.glyphPreset.addEventListener("change", () => { els.glyphs.value = els.glyphPreset.value; rerender(); });
  els.blocksPreset.addEventListener("change", () => { els.blocksGlyphs.value = els.blocksPreset.value; rerender(); });

  // Color mode + ink color
  els.colorMode.addEventListener("change", () => {
    els.inkWrap.classList.toggle("hidden", els.colorMode.value !== "single");
    rerender();
  });
  els.inkColor.addEventListener("input", rerender);

  // Export frame
  els.frame.addEventListener("change", () => { els.frameWrap.classList.toggle("hidden", !els.frame.checked); rerender(); });
  els.frameSize.addEventListener("input", () => { els.frameSizeVal.textContent = els.frameSize.value; rerender(); });

  els.cols.addEventListener("input", () => { syncRangePair(els.cols, els.colsNum); rerender(); });
  els.colsNum.addEventListener("input", () => { els.cols.value = els.colsNum.value; rerender(); });
  els.rows.addEventListener("input", () => { syncRangePair(els.rows, els.rowsNum); rerender(); });
  els.rowsNum.addEventListener("input", () => { els.rows.value = els.rowsNum.value; rerender(); });
  els.autoRows.addEventListener("change", () => { els.rowsWrap.classList.toggle("hidden", els.autoRows.checked); rerender(); });

  els.autoFontSize.addEventListener("change", () => { els.fontSizeWrap.classList.toggle("hidden", els.autoFontSize.checked); rerender(); });
  els.fontSize.addEventListener("input", () => { els.fontSizeVal.textContent = els.fontSize.value; rerender(); });

  els.fontFamily.addEventListener("change", () => {
    if (els.fontFamily.selectedOptions[0]?.dataset.custom) els.fontFile.click();
    else { customFontFamily = null; rerender(); }
  });
  els.fontFile.addEventListener("change", async () => {
    const file = els.fontFile.files[0];
    if (!file) return;
    try {
      const buf = await file.arrayBuffer();
      const face = new FontFace("TEATCustom", buf);
      await face.load();
      document.fonts.add(face);
      customFontFamily = "TEATCustom";
      els.fileMeta.textContent = `Custom font: ${file.name}`;
      rerender();
    } catch { setError("Couldn't load that font file."); }
  });

  bindValueBadge("gammaVal", els.gamma, (v) => parseFloat(v).toFixed(2));
  bindValueBadge("preBrightenVal", els.preBrighten, (v) => parseFloat(v).toFixed(2));
  bindValueBadge("brightnessVal", els.brightness, (v) => parseFloat(v).toFixed(2));
  bindValueBadge("contrastVal", els.contrast, (v) => parseFloat(v).toFixed(2));
  bindValueBadge("saturationVal", els.saturation, (v) => parseFloat(v).toFixed(2));
  bindValueBadge("cellUnderlayVal", els.cellUnderlay, (v) => parseFloat(v).toFixed(2));
  bindValueBadge("colPadVal", els.colPad);
  bindValueBadge("rowPadVal", els.rowPad);
  [els.gamma, els.preBrighten, els.brightness, els.contrast, els.saturation, els.cellUnderlay, els.colPad, els.rowPad].forEach((el) => el.addEventListener("input", rerender));

  els.background.addEventListener("input", rerender);
  els.downloadBtn.addEventListener("click", download);
  els.copyBtn.addEventListener("click", copyToClipboard);
  els.copyTextBtn.addEventListener("click", copyTextArt);
  els.downloadTxtBtn.addEventListener("click", downloadTxt);
  els.viewToggle.addEventListener("click", toggleView);
  els.randomBtn.addEventListener("click", randomize);
}

function applyPreset(name) {
  const set = (el, v) => { el.value = v; };
  if (name === "hello") {
    els.mode.value = "color-text"; set(els.text, "Hello World"); els.repeat.checked = true; set(els.repeatEnd, ""); set(els.cols, 120);
  } else if (name === "density") {
    els.mode.value = "density"; set(els.cols, 100);
  } else if (name === "blocks") {
    els.mode.value = "blocks"; set(els.cols, 80); set(els.cellUnderlay, 0.25);
  } else if (name === "love") {
    els.mode.value = "color-text"; set(els.text, "love"); els.repeat.checked = true; set(els.cols, 140);
  }
  els.colsNum.value = els.cols.value;
  els.cellUnderlayVal.textContent = parseFloat(els.cellUnderlay.value).toFixed(2);
  syncModeVisibility();
  scheduleRender();
}

wire();
syncModeVisibility();
loadSample();
