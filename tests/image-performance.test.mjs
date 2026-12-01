import assert from "node:assert/strict";
import test from "node:test";
import { existsSync, readFileSync, statSync } from "node:fs";

const asset = (path) => new URL(`../${path}`, import.meta.url);

const tags = (html, name) => html.match(new RegExp(`<${name}\\b[^>]*>`, "gi")) ?? [];
const attribute = (tag, name) => tag?.match(new RegExp(`\\s${name}\\s*=\\s*(["'])([\\s\\S]*?)\\1`, "i"))?.[2];
const normalizeSpace = (value) => (value ?? "").replace(/\s+/g, " ").trim();
const srcsetCandidates = (source) => (attribute(source, "srcset") ?? "")
  .split(",").map(normalizeSpace);
const archivedPublicationCoverStems = [
  "paper-pivot-cover", "paper-runtime-cover", "paper-pivot-concept-v2", "paper-runtime-concept-v2",
];
const extractedFigureStems = ["paper-lora-attribution", "paper-qeschunker-overview", "paper-nominate-adjudicate-overview"];
const pendingBackgroundStem = "paper-figure-pending-background";
const freshLifeStems = [
  "sunny-patio", "steaming-pool-boardwalk", "las-vegas-sign", "desert-road", "desert-house",
  "mirror-portrait", "living-room-reading", "patio-chair", "patio-red-drink", "poolside-closeup",
  "poolside-lounge", "las-vegas-walkway", "desert-sunset", "stone-arcade", "university-courtyard",
];
const originalLifeStems = [
  "life-road-red-shirt", "life-camera-portrait", "life-jellyfish-aquarium",
  "glasgow-graduation-group", "glasgow-bute-hall-night", "glasgow-graduation-portrait",
  "glasgow-arches-portrait", "glasgow-graduation-contact-sheet", "glasgow-graduation-reception",
  "glasgow-graduation-friends", "ntu-campus", "seaside-cafe", "red-pavilion-portrait",
  "ninghai-swing-seated", "ninghai-swing-front", "beach-walk", "garden-rabbit", "coastal-temple",
];
const avatarStem = "avatar-20261011";

function assertNoMetadata(path) {
  const bytes = readFileSync(asset(path));
  for (const signature of [
    Buffer.from("Exif\0\0", "binary"),
    Buffer.from("http://ns.adobe.com/xap/1.0/", "ascii"),
    Buffer.from("Photoshop 3.0", "ascii"),
  ]) {
    assert.equal(bytes.includes(signature), false, `${path} must be metadata-free`);
  }
}

function assertWebP(path, maxBytes) {
  assert.equal(existsSync(asset(path)), true, `${path} must exist`);
  const bytes = readFileSync(asset(path));
  assert.equal(bytes.subarray(0, 4).toString("ascii"), "RIFF");
  assert.equal(bytes.subarray(8, 12).toString("ascii"), "WEBP");
  assert.ok(statSync(asset(path)).size <= maxBytes, `${path} must be <= ${maxBytes} bytes`);
}

test("responsive avatar variants are real compact WebP assets", () => {
  for (const [width, maxBytes] of [[208, 12_000], [352, 20_000], [528, 30_000]]) {
    const path = `images/generated/${avatarStem}-${width}.webp`;
    assertWebP(path, maxBytes);
    assertNoMetadata(path);
  }
  assertNoMetadata(`images/generated/${avatarStem}-528.jpg`);
  assertNoMetadata(`images/${avatarStem}.jpg`);
});

test("real figures, the shared pending background, and retained archived covers have responsive WebP variants", () => {
  const variants = {
    "paper-silica-identifiability": [320, 640, 960],
    "paper-timbre-overview": [320, 640, 960],
    "paper3-cicl-pipeline": [320, 640, 850],
    "paper2-suffix-tree": [320, 640, 678],
    "paper1-hypergraph": [320, 640, 692],
    ...Object.fromEntries(extractedFigureStems.map((stem) => [stem, [320, 640, 960]])),
    [pendingBackgroundStem]: [320, 640, 960],
    ...Object.fromEntries(archivedPublicationCoverStems.map((stem) => [stem, [320, 640, 960]])),
  };
  for (const [stem, widths] of Object.entries(variants)) {
    for (const width of widths) {
      assertWebP(`images/generated/${stem}-${width}.webp`, 90_000);
    }
  }
  for (const stem of [...archivedPublicationCoverStems, ...extractedFigureStems, pendingBackgroundStem]) {
    const png = readFileSync(asset(`images/${stem}.png`));
    assert.deepEqual([...png.subarray(0, 8)], [137, 80, 78, 71, 13, 10, 26, 10],
      `${stem} must be a real PNG image asset`);
  }
});

test("every current Life Photo has compact 320-pixel and 640-pixel WebP variants", () => {
  const life = readFileSync(asset("life.html"), "utf8");
  const stems = [...life.matchAll(/src="images\/life\/([^\"]+)\.jpg"/g)]
    .map((match) => match[1]);
  assert.equal(new Set(stems).size, 33);
  for (const stem of new Set(stems)) {
    assertWebP(`images/life/generated/${stem}-320.webp`, 100_000);
    assertWebP(`images/life/generated/${stem}-640.webp`, 180_000);
  }
});

test("Life Photo JPEG fallbacks expose no private metadata blocks", () => {
  const life = readFileSync(asset("life.html"), "utf8");
  const stems = [...life.matchAll(/src="images\/life\/([^\"]+)\.jpg"/g)]
    .map((match) => match[1]);
  for (const stem of new Set(stems)) {
    assertNoMetadata(`images/life/${stem}.jpg`);
  }
});

const index = readFileSync(asset("index.html"), "utf8");
const life = readFileSync(asset("life.html"), "utf8");
const releaseToken = "20261124-photo-speed-1";
const agentScriptToken = "20261201-silica-arxiv-1";

test("homepage uses the prioritized responsive portrait while Life keeps gallery-only images", () => {
  const portraits = tags(index, "img").filter((tag) => attribute(tag, "src") === `images/generated/${avatarStem}-528.jpg`);
  assert.equal(portraits.length, 1, "homepage must retain one real hero portrait");
  const portrait = portraits[0];
  assert.equal(attribute(portrait, "width"), "528");
  assert.equal(attribute(portrait, "height"), "528");
  assert.equal(attribute(portrait, "fetchpriority"), "high");
  assert.equal(attribute(portrait, "decoding"), "async");
  assert.notEqual(attribute(portrait, "loading"), "lazy");

  const source = tags(index, "source").find((tag) => attribute(tag, "srcset")?.includes(`${avatarStem}-208.webp`));
  assert.ok(source, "homepage portrait must retain its responsive source");
  assert.equal(attribute(source, "type"), "image/webp");
  assert.deepEqual(srcsetCandidates(source), [208, 352, 528].map((width) => `images/generated/${avatarStem}-${width}.webp ${width}w`));
  assert.equal(normalizeSpace(attribute(source, "sizes")), "(max-width: 600px) 104px, (max-width: 1150px) 180px, (min-width: 1700px) 320px, 240px");
  assert.doesNotMatch(index, /images\/generated\/avatar-(?:208|352|528)\.(?:webp|jpg)/,
    "the homepage must not fetch the retired portrait variants");
  assert.doesNotMatch(life, /images\/generated\/avatar-/);
  assert.equal(tags(life, "img").length, 33, "Life must not fetch an additional profile portrait");
});

test("critical photos preload the same AVIF candidate that their picture selects", () => {
  for (const [page, path, widths] of [
    [index, `images/generated/${avatarStem}`, [208, 256, 352, 528]],
    [life, "images/life/generated/sunny-patio", [320, 640, 800, 960, 1280, 1920]],
  ]) {
    const picture = page.match(/<picture>[\s\S]*?<\/picture>/)?.[0];
    const primary = tags(picture, "source")[0];
    assert.equal(attribute(primary, "type"), "image/avif");
    assert.deepEqual(srcsetCandidates(primary), widths.map((width) => `${path}-${width}.avif ${width}w`));
    const preloads = tags(page, "link").filter((tag) => attribute(tag, "as") === "image");
    assert.equal(preloads.length, 1);
    const [preload] = preloads;
    assert.equal(attribute(preload, "rel"), "preload");
    assert.equal(attribute(preload, "type"), "image/avif");
    assert.equal(attribute(preload, "fetchpriority"), "high");
    assert.equal(attribute(preload, "imagesrcset"), attribute(primary, "srcset"));
    assert.equal(attribute(preload, "imagesizes"), attribute(primary, "sizes"));
  }
});

test("paper figures are responsive and lazy", () => {
  const figures = (index.match(/<figure\b[^>]*>[\s\S]*?<\/figure>/gi) ?? []).filter((figure) =>
    (attribute(tags(figure, "figure")[0], "class") ?? "").split(/\s+/).includes("publication-card-figure"),
  );
  assert.equal(figures.length, 9, "all nine public articles have a real figure");
  assert.doesNotMatch(index, /When KL Regularization Fails|ZCPO|paper-zcpo/i,
    "the unresolved KL manuscript must not remain in the public homepage");
  for (const figure of figures) {
    assert.equal(tags(figure, "picture").length, 1);
    const sources = tags(figure, "source");
    assert.equal(sources.length, 1);
    assert.equal(attribute(sources[0], "type"), "image/webp");
    assert.equal(normalizeSpace(attribute(sources[0], "sizes")),
      "(max-width: 600px) calc(100vw - 40px), (max-width: 1150px) 220px, 40vw");
    const images = tags(figure, "img");
    assert.equal(images.length, 1);
    assert.equal(attribute(images[0], "loading"), "lazy");
    assert.equal(attribute(images[0], "decoding"), "async");
    assert.ok(Number(attribute(images[0], "width")) > 0);
    assert.ok(Number(attribute(images[0], "height")) > 0);
    assert.equal(tags(figure, "figcaption").length, 0);
    assert.equal(normalizeSpace(figure.replace(/<[^>]*>/g, "")), "",
      "real paper figures retain their caption-free container");
  }
  assert.doesNotMatch(index, /publication-card-figure-pending/);
  assert.equal(figures.reduce((total, figure) => total + tags(figure, "img").length, 0), 9);
  assert.doesNotMatch(index, /paper-(?:vla|lora|qeschunker|pivot|runtime)-cover|paper-(?:pivot|runtime)-concept-v2|publication-card-figure-illustration|Concept illustration|待补充|示意配图|Figure coming soon/,
    "the active homepage must not load archived concept covers");

  const candidates = {
    "paper-silica-identifiability": [320, 640, 960],
    "paper-runtime-stack-overview": [320, 640, 960],
    "paper-timbre-overview": [320, 640, 960],
    "paper3-cicl-pipeline": [320, 640, 850],
    "paper2-suffix-tree": [320, 640, 678],
    "paper1-hypergraph": [320, 640, 692],
    ...Object.fromEntries(extractedFigureStems.map((stem) => [stem, [320, 640, 960]])),
  };
  for (const [stem, widths] of Object.entries(candidates)) {
    const figure = figures.find((entry) => entry.includes(`images/generated/${stem}-`));
    assert.ok(figure, `${stem} must keep its own responsive figure`);
    const source = tags(figure, "source")[0];
    assert.deepEqual(srcsetCandidates(source), widths.map((width) => `images/generated/${stem}-${width}.webp ${width}w`));
    assert.equal(attribute(tags(figure, "img")[0], "src"), `images/${stem}.png`, `${stem} must retain its real figure fallback`);
    assert.equal(normalizeSpace(attribute(source, "sizes")), "(max-width: 600px) calc(100vw - 40px), (max-width: 1150px) 220px, 40vw");
  }
});

test("Life Photos prepend fifteen fresh fallbacks without changing the original eighteen-image order", () => {
  const expected = [...freshLifeStems, ...originalLifeStems];
  assert.deepEqual(tags(life, "img").map((image) => attribute(image, "src")), expected.map((stem) => `images/life/${stem}.jpg`));
  for (const stem of expected) assert.equal(existsSync(asset(`images/life/${stem}.jpg`)), true);
});

test("Life Photos keep one prioritized gallery image and thirty-two lazy images", () => {
  const gallery = life.match(/<section class="life-gallery"[\s\S]*?<\/section>/)?.[0] ?? "";
  assert.equal((gallery.match(/fetchpriority="high"/g) ?? []).length, 1);
  assert.equal((gallery.match(/loading="lazy"/g) ?? []).length, 32);
  const pictures = gallery.match(/<picture>[\s\S]*?<\/picture>/g) ?? [];
  assert.equal(pictures.length, 33);
  for (const picture of pictures) {
    const stem = picture.match(/src="images\/life\/([^\"]+)\.jpg"/)?.[1];
    const sourceWidth = Number(picture.match(/\bwidth="(\d+)"/)?.[1]);
    assert.ok(stem && sourceWidth, "every Life picture must retain its JPEG fallback dimensions");
    const widths = new Set([Math.min(320, sourceWidth), Math.min(640, sourceWidth), Math.min(960, sourceWidth), Math.min(1280, sourceWidth), sourceWidth]);
    for (const width of widths) {
      assert.match(picture, new RegExp(`${stem}-${width}\\.webp ${width}w`));
    }
  }
});

test("Life Photo sizes match every final mosaic slot without crossing image tiers", () => {
  const tiles = [...life.matchAll(/<figure class="([^"]*\blife-tile\b[^"]*)">([\s\S]*?)<\/figure>/g)];
  assert.equal(tiles.length, 33);
  const newestDesktopSizes = new Map([
    ["desert-house", "(min-width: 1700px) calc(41.666667vw - 136.833333px), calc(41.666667vw - 110.166667px)"],
    ["stone-arcade", "(min-width: 1700px) calc(50vw - 163px), calc(50vw - 131px)"],
    ["university-courtyard", "(min-width: 1700px) calc(50vw - 163px), calc(50vw - 131px)"],
  ]);

  for (const [, className, tile] of tiles) {
    const isLead = className.includes("life-tile--lead");
    const isWide = className.includes("life-tile--wide");
    const isOpeningPortrait = className.includes("life-tile--opening-portrait");
    const isLandscape = className.includes("life-tile--landscape");
    const phone = isLead || isWide ? "320px" : "160px";
    const largerMobile = isLead || isWide ? "calc(100vw - 62px)" : "calc(50vw - 32px)";
    const compact = isLead ? "361px" : isWide ? "270px" : "179px";
    const tablet = isLead ? "596px" : isWide ? "448px" : "297px";
    const stem = tile.match(/src="images\/life\/([^\"]+)\.jpg"/)?.[1];
    const desktop = newestDesktopSizes.get(stem) ?? (isLead ? "756px" : isWide ? "568px" : isOpeningPortrait || isLandscape ? "378px" : "284px");
    const expected = `(max-width: 420px) ${phone}, (max-width: 600px) ${largerMobile}, (max-width: 840px) ${compact}, (max-width: 1199px) ${tablet}, ${desktop}`;
    assert.equal(normalizeSpace(attribute(tags(tile, "source")[0], "sizes")), expected,
      `${stem} must describe its complete final slot ladder`);
  }
});

test("both pages use the release cache token for changed CSS and JavaScript", () => {
  for (const page of [index, life]) {
    const stylesheets = tags(page, "link").filter((tag) => attribute(tag, "rel") === "stylesheet");
    assert.equal(stylesheets.length, 2, "initial rendering uses only local stylesheets");
    const siteStylesheets = stylesheets.filter((tag) => /^(?:phd|editorial)-styles\.css(?:\?|$)/.test(attribute(tag, "href") ?? ""));
    assert.deepEqual(siteStylesheets.map((tag) => attribute(tag, "href")), [
      `phd-styles.css?v=${releaseToken}`,
      `editorial-styles.css?v=${releaseToken}`,
    ], "both pages must load the base skin before the release-matched editorial overrides");
    const scripts = tags(page, "script").filter((tag) => /^phd-main\.js(?:\?|$)/.test(attribute(tag, "src") ?? ""));

    assert.equal(scripts.length, 1, "page must load the changed JavaScript through one script element");
    assert.equal(attribute(scripts[0], "src"), `phd-main.js?v=${agentScriptToken}`);
    assert.equal(attribute(scripts[0], "type"), "module");
    assert.doesNotMatch(page, /20260806-profile-release-2|20261008-publications-1|20261008-editorial-1(?!\d)/);
  }
});
