"use strict";
/* Extract the pure CORE block from index.html and test it in Node. */
const fs = require("fs"), path = require("path"), assert = require("assert");
const html = fs.readFileSync(path.join(__dirname, "..", "index.html"), "utf8");
const core = html.split("/* ==== CORE (pure, unit-tested) ==== */")[1]
                 .split("/* ==== /CORE ==== */")[0];
const { slugify, isHeicFile, heifBrand, isCheckerPixel, analyzeBorder, isSpriteBackground, removeBackground, alphaBounds, crc32, makeZip } =
  new Function(core + ";return {slugify,isHeicFile,heifBrand,isCheckerPixel,analyzeBorder,isSpriteBackground,removeBackground,alphaBounds,crc32,makeZip};")();

let passed = 0;
const ok = (name, fn) => { fn(); passed++; console.log("ok -", name); };

ok("slugify", () => {
  assert.strictEqual(slugify("My Cool Cat!!.png"), "my-cool-cat");
  assert.strictEqual(slugify("ChatGPT Image Dec 21.png"), "chatgpt-image-dec-21");
  assert.strictEqual(slugify("!!!.png"), "asset");
});

ok("isHeicFile", () => {
  assert.ok(isHeicFile("1000050300.heic", ""));
  assert.ok(isHeicFile("IMG_0001.HEIF", ""));
  assert.ok(isHeicFile("photo", "image/heic"));
  assert.ok(isHeicFile("photo", "image/heif"));
  assert.ok(!isHeicFile("cat.png", "image/png"));
  assert.ok(!isHeicFile("cat.jpg", "image/jpeg"));
  assert.ok(!isHeicFile("", ""));
});

ok("heifBrand sniffs ftyp brands", () => {
  const hdr = brand => new Uint8Array([
    0, 0, 0, 24, ...[... "ftyp"].map(c => c.charCodeAt(0)),
    ...[...brand].map(c => c.charCodeAt(0)), 0, 0, 0, 0]);
  assert.ok(heifBrand(hdr("heic")));
  assert.ok(heifBrand(hdr("mif1")));
  assert.ok(heifBrand(hdr("hevc")));
  assert.ok(!heifBrand(hdr("avif")), "AVIF left to the browser");
  assert.ok(!heifBrand(hdr("mp42")), "MP4 is not HEIF");
  // JPEG data under a .heic name (some phones do this): not HEIF by header
  assert.ok(!heifBrand(new Uint8Array([0xFF, 0xD8, 0xFF, 0xE1, 0, 0, 0, 0, 0, 0, 0, 0])));
  assert.ok(!heifBrand(new Uint8Array([1, 2, 3])));
  assert.ok(!heifBrand(null));
});

ok("isCheckerPixel", () => {
  assert.ok(isCheckerPixel(240, 240, 245));   // white square
  assert.ok(isCheckerPixel(185, 188, 200));   // grey square
  assert.ok(!isCheckerPixel(124, 92, 255));   // saturated purple subject
  assert.ok(!isCheckerPixel(20, 20, 30));     // dark outline
});

/* Build a synthetic AI sprite: checkerboard background, purple disc subject
   with a dark outline and an enclosed checker hole. */
function synthetic(w, h) {
  const d = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 4;
    const sq = ((x >> 3) + (y >> 3)) % 2 === 0;
    d[i] = d[i + 1] = d[i + 2] = sq ? 242 : 188; d[i + 3] = 255;
    const dx = x - w / 2, dy = y - h / 2, r = Math.hypot(dx, dy);
    if (r < 26) { d[i] = 124; d[i + 1] = 92; d[i + 2] = 255; }        // subject
    if (r >= 26 && r < 29) { d[i] = 20; d[i + 1] = 20; d[i + 2] = 30; } // outline
    if (Math.hypot(x - w / 2, y - h / 2) < 7) {                          // enclosed hole
      const s2 = ((x >> 2) + (y >> 2)) % 2 === 0;
      d[i] = d[i + 1] = d[i + 2] = s2 ? 242 : 188;
    }
  }
  return d;
}

ok("removeBackground clears checker, keeps subject", () => {
  const w = 100, h = 100;
  const { data, ratio } = removeBackground(synthetic(w, h), w, h);
  assert.strictEqual(data[3], 0, "corner transparent");
  const c = (50 * w + 38) * 4; // inside subject, outside hole
  assert.strictEqual(data[c + 3], 255, "subject opaque");
  assert.deepStrictEqual([data[c], data[c + 1], data[c + 2]], [124, 92, 255]);
  const hole = (50 * w + 50) * 4;
  assert.strictEqual(data[hole + 3], 0, "enclosed checker hole cleared");
  assert.ok(ratio > 0.6 && ratio < 0.95, "sane removed ratio " + ratio);
});

ok("removeBackground keeps already-transparent image", () => {
  const w = 20, h = 20, d = new Uint8ClampedArray(w * h * 4);
  const i = (10 * w + 10) * 4; d[i] = 255; d[i + 3] = 255;
  const { data } = removeBackground(d, w, h);
  assert.strictEqual(data[i + 3], 255);
});

/* Regression (2026-12-22): a real HEIC photo had 62% removed — bright skin
   and white clothes matched "checkerboard". A photo-like border (many
   colours) must keep the original completely untouched. */
ok("removeBackground keeps a real photo untouched", () => {
  const w = 120, h = 120, d = new Uint8ClampedArray(w * h * 4);
  let seed = 42; const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 4;
    // busy photo background: roof/wall/sky bands with noise, many colours
    d[i]     = 40 + (y * 2) % 160 + rnd() * 50;
    d[i + 1] = 30 + (x * 3) % 140 + rnd() * 50;
    d[i + 2] = 60 + ((x + y) * 2) % 150 + rnd() * 50;
    d[i + 3] = 255;
    // bright low-saturation "skin / white clothes" subject in the middle
    if (x > 35 && x < 85 && y > 30 && y < 110) {
      d[i] = 238; d[i + 1] = 230; d[i + 2] = 222;
    }
    if (Math.hypot(x - 60, y - 45) < 14) { d[i] = 232; d[i + 1] = 205; d[i + 2] = 190; }
  }
  const border = analyzeBorder(d, w, h);
  assert.ok(!isSpriteBackground(border), "photo border is not a sprite bg " + JSON.stringify(border));
  const { data, ratio, keptOriginal } = removeBackground(d, w, h);
  assert.ok(keptOriginal, "kept original");
  assert.strictEqual(ratio, 0);
  for (let i = 3; i < data.length; i += 4)
    assert.strictEqual(data[i], 255, "every pixel still opaque");
});

ok("removeBackground still clears a flat colour background", () => {
  const w = 100, h = 100, d = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 4;
    d[i] = 30; d[i + 1] = 200; d[i + 2] = 60; d[i + 3] = 255; // flat green
    if (Math.hypot(x - 50, y - 50) < 25) { d[i] = 200; d[i + 1] = 40; d[i + 2] = 40; }
  }
  const { data, ratio, keptOriginal } = removeBackground(d, w, h);
  assert.ok(!keptOriginal);
  assert.strictEqual(data[3], 0, "flat bg cleared");
  assert.strictEqual(data[(50 * w + 50) * 4 + 3], 255, "subject kept");
  assert.ok(ratio > 0.6, "ratio " + ratio);
});

ok("solid white clothing inside a checker sprite is kept", () => {
  const w = 100, h = 100, d = synthetic(w, h);
  // repaint subject interior solid white (white shirt), outline stays
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (Math.hypot(x - 50, y - 50) < 24) {
      const i = (y * w + x) * 4;
      d[i] = d[i + 1] = d[i + 2] = 248; d[i + 3] = 255;
    }
  }
  const { data } = removeBackground(d, w, h);
  assert.strictEqual(data[3], 0, "checker bg cleared");
  assert.strictEqual(data[(50 * w + 50) * 4 + 3], 255, "white shirt kept");
});

ok("alphaBounds trims margins", () => {
  const w = 100, h = 100;
  const { data } = removeBackground(synthetic(w, h), w, h);
  const b = alphaBounds(data, w, h);
  assert.ok(b && b.w >= 54 && b.w <= 62 && b.h >= 54 && b.h <= 62, JSON.stringify(b));
  assert.strictEqual(alphaBounds(new Uint8ClampedArray(400), 10, 10), null);
});

ok("crc32 known vector", () => {
  assert.strictEqual(crc32(new TextEncoder().encode("123456789")), 0xCBF43926);
});

(async () => {
  const blob = makeZip([
    { name: "a.png", bytes: new Uint8Array([137, 80, 78, 71]) },
    { name: "sprite-sheet.json", bytes: new TextEncoder().encode("{}") },
  ]);
  const buf = Buffer.from(await blob.arrayBuffer());
  assert.strictEqual(buf.readUInt32LE(0), 0x04034b50, "local header");
  assert.strictEqual(buf.readUInt32LE(buf.length - 22), 0x06054b50, "end record");
  assert.strictEqual(buf.readUInt16LE(buf.length - 22 + 10), 2, "2 entries");
  fs.writeFileSync("/tmp/packfix-test.zip", buf);
  passed++; console.log("ok - makeZip structure (verify with unzip -t)");
  console.log(`\n${passed} tests passed`);
})().catch(e => { console.error(e); process.exit(1); });
