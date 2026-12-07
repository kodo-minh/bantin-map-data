#!/usr/bin/env node
// render.mjs - dựng bản đồ SVG 340x300 cho bản tin (chỉ chế độ tối) (tỉnh VN/JP, nước, hai bên xung đột, thế giới).
// Cách dùng:  node render.mjs spec.json out.json [thư_mục_dữ_liệu]
// Thư mục dữ liệu (mặc định: cạnh script) cần có vn34.geojson, jp47.geojson, countries-50m.json.
// Đầu ra out.json: { css, maps:[{id, figure, svg, report}] }  (xem README.md để biết cú pháp spec)
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { geoMercator, geoNaturalEarth1, geoPath, geoArea, geoBounds, geoDistance, geoCentroid } from "d3-geo";
import polylabel from "polylabel";
import * as ts from "topojson-server";
import * as tc from "topojson-client";

const W = 340, H = 300;
const HERE = path.dirname(fileURLToPath(import.meta.url));
const [, , SPEC, OUT, DATA = HERE] = process.argv;

// ---------- tên nước tiếng Việt (khóa: properties.name của world-atlas) ----------
const VN_NAMES = {
  Vietnam: "Việt Nam", Laos: "Lào", Cambodia: "Campuchia", China: "Trung Quốc", Thailand: "Thái Lan",
  Myanmar: "Myanmar", Malaysia: "Malaysia", Japan: "Nhật Bản", "South Korea": "Hàn Quốc", "North Korea": "Triều Tiên",
  Russia: "Nga", Philippines: "Philippines", Indonesia: "Indonesia", Taiwan: "Đài Loan", Mongolia: "Mông Cổ",
  India: "Ấn Độ", Bangladesh: "Bangladesh", Pakistan: "Pakistan", Iran: "Iran", Iraq: "Iraq", Israel: "Israel",
  Ukraine: "Ukraine", "United States of America": "Mỹ", Germany: "Đức", France: "Pháp", "United Kingdom": "Anh",
  Italy: "Ý", Spain: "Tây Ban Nha", Poland: "Ba Lan", Belarus: "Belarus", Turkey: "Thổ Nhĩ Kỳ", Syria: "Syria",
  Kuwait: "Kuwait", "Saudi Arabia": "Ả Rập Xê Út", Brunei: "Brunei", Singapore: "Singapore", Australia: "Úc",
  Canada: "Canada", Mexico: "Mexico", Brazil: "Brazil", Egypt: "Ai Cập", Afghanistan: "Afghanistan",
  Kazakhstan: "Kazakhstan", Nepal: "Nepal", Bhutan: "Bhutan", Netherlands: "Hà Lan", Belgium: "Bỉ",
  Switzerland: "Thụy Sĩ", Austria: "Áo", Czechia: "Séc", Romania: "Romania", Moldova: "Moldova", Lebanon: "Li Băng",
  Jordan: "Jordan", Yemen: "Yemen", Oman: "Oman", "United Arab Emirates": "UAE", Qatar: "Qatar", Bahrain: "Bahrain",
  Greece: "Hy Lạp", Hungary: "Hungary", Finland: "Phần Lan", Sweden: "Thụy Điển", Norway: "Na Uy", Denmark: "Đan Mạch",
  Portugal: "Bồ Đào Nha", Ireland: "Ireland", Argentina: "Argentina", Cuba: "Cuba", Venezuela: "Venezuela",
  Lithuania: "Litva", Latvia: "Latvia", Estonia: "Estonia", Slovakia: "Slovakia", Serbia: "Serbia", Georgia: "Gruzia",
  Armenia: "Armenia", Azerbaijan: "Azerbaijan", Uzbekistan: "Uzbekistan", "Sri Lanka": "Sri Lanka",
  "Timor-Leste": "Đông Timor", "Papua New Guinea": "Papua New Guinea", "New Zealand": "New Zealand",
  "South Africa": "Nam Phi", Nigeria: "Nigeria", Ethiopia: "Ethiopia", Kenya: "Kenya",
};

const CSS = `
:root{--sea:#1c3a4d;--land:#5b5642;--fc:#343a3d;--hl:#c97a1c;--hl2:#2b8f84;--hg:#C00000;--hgo:#C00000;--hgt:#ff8f8f;--ring:#ff5a4a;--prov:#8d8574;--bd:#7d7766;--mk:#ff6a3d;--mkh:#ffffff40;--river:#6bb6e8;--sea-t:#d4efff;--sea-s:#07141c}
.map svg path,.map svg circle,.map svg line{vector-effect:non-scaling-stroke}
.map .sea{fill:var(--sea)}
.map .land{fill:var(--land);stroke:var(--bd);stroke-width:.8}
.map .fc{fill:var(--fc);stroke:var(--bd);stroke-width:.8}
.map .hl{fill:var(--hl);stroke:var(--prov);stroke-width:1.2}
.map .hl2{fill:var(--hl2);stroke:var(--prov);stroke-width:1.2}
.map .hg{fill:var(--hg);stroke:var(--hgo);stroke-width:1}
.map .hgr{fill:none;stroke:var(--ring);stroke-width:3.6}
.map .hgl{fill:none;stroke:var(--hgt);stroke-width:.7}
.map .prov{fill:none;stroke:var(--prov);stroke-width:1.2;stroke-linejoin:round}
.map .river{fill:none;stroke:var(--river);stroke-width:1.4}
.map .mkh{fill:var(--mkh)}
.map .mk{fill:var(--mk);stroke:#fff;stroke-width:1}
.map text{font-family:'Be Vietnam Pro','Inter',system-ui,sans-serif;text-anchor:middle;paint-order:stroke;stroke-linejoin:round;fill:#fff;pointer-events:none}
.map .lh{stroke:#2b1600;stroke-width:4;font-weight:800}
.map .ln{stroke:#1d1b15;stroke-width:3.4;font-weight:600}
.map .lg{stroke:#5c0000;stroke-width:3.4;font-weight:700}
.map .ls{fill:var(--sea-t);stroke:var(--sea-s);stroke-width:3.2;font-style:italic;font-weight:600}
.map .lr{fill:var(--sea-t);stroke:var(--sea-s);stroke-width:3;font-style:italic;font-weight:600}
.map figcaption{font-size:.85em;margin:.4em 0 .3em}
.map .legend{display:flex;flex-wrap:wrap;gap:.25em .9em;font-size:.82em}
.map .legend span{display:inline-flex;align-items:center;gap:.35em}
.map .sw{display:inline-block;width:1.1em;height:.8em;border:1px solid var(--bd);border-radius:2px}
.map .sw.sea{background:var(--sea)}.map .sw.land{background:var(--land)}.map .sw.fc{background:var(--fc)}
.map .sw.hl{background:var(--hl)}.map .sw.hl2{background:var(--hl2)}.map .sw.hg{background:var(--hg)}
.map .sw.hgr{background:none;border:2px solid var(--ring);border-radius:50%;width:.9em}
.map .sw.mk{background:var(--mk);border-radius:50%;width:.8em}
.map .sw.river{background:var(--river);height:.25em}
`;

// ---------- tiện ích ----------
const strip = (s) => String(s).normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/đ/g, "d").replace(/Đ/g, "D").toLowerCase().replace(/[^a-z0-9぀-鿿]/g, "");
const normJP = (s) => strip(s).replace(/(prefecture|ken|fu|to|do)$/, "").replace(/[県府都道]$/, "");
const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const num = (v) => Math.round(v * 10) / 10;

function rewind(f) {
  const fix = (poly) => (geoArea({ type: "Polygon", coordinates: poly }) > 2 * Math.PI ? poly.map((r) => r.slice().reverse()) : poly);
  const g = f.geometry;
  if (!g) return f;
  if (g.type === "Polygon") return { ...f, geometry: { type: "Polygon", coordinates: fix(g.coordinates) } };
  if (g.type === "MultiPolygon") return { ...f, geometry: { type: "MultiPolygon", coordinates: g.coordinates.map(fix) } };
  return f;
}
// where (tùy chọn): {"admin":"China","name":"Guangdong"} — lọc theo từng khóa; "name" khớp name, name_en, name_vi hoặc gn_name (bỏ dấu, không phân biệt hoa thường)
function readFeatures(file, where) {
  const j = JSON.parse(fs.readFileSync(file, "utf8"));
  let fs_ = j.type === "FeatureCollection" ? j.features : j.type === "Feature" ? [j] : [{ type: "Feature", properties: {}, geometry: j }];
  if (where) {
    const ok = (p, k, v) => {
      const keys = k === "name" ? ["name", "name_en", "name_vi", "gn_name"] : [k];
      const vs = (Array.isArray(v) ? v : [v]).map(strip);
      return keys.some((kk) => p[kk] != null && vs.includes(strip(p[kk])));
    };
    const all = fs_;
    fs_ = all.filter((f) => Object.entries(where).every(([k, v]) => ok(f.properties || {}, k, v)));
    if (!fs_.length) {
      const scope = where.admin ? all.filter((f) => ok(f.properties || {}, "admin", where.admin)) : all;
      const names = [...new Set(scope.map((f) => f.properties?.name).filter(Boolean))].slice(0, 80);
      throw new Error(`Không thấy ${JSON.stringify(where)} trong ${path.basename(file)}. Tên có sẵn: ${names.join(", ")}`);
    }
  }
  return fs_.map(rewind);
}
const unionBounds = (feats) => {
  let w = 180, s = 90, e = -180, n = -90;
  for (const f of feats) {
    const [[a, b], [c, d]] = geoBounds(f);
    if (a > c) continue; // vắt qua kinh tuyến 180: bỏ qua
    w = Math.min(w, a); s = Math.min(s, b); e = Math.max(e, c); n = Math.max(n, d);
  }
  return [w, s, e, n];
};

// ---------- hình học điểm ảnh ----------
const ringArea = (r) => { let a = 0; for (let i = 0, n = r.length; i < n; i++) { const [x1, y1] = r[i], [x2, y2] = r[(i + 1) % n]; a += x1 * y2 - x2 * y1; } return a / 2; };
function inRing(p, r) {
  let c = false;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const [xi, yi] = r[i], [xj, yj] = r[j];
    if (yi > p[1] !== yj > p[1] && p[0] < ((xj - xi) * (p[1] - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
}
function piecesFromPath(d) {
  const rings = [];
  for (const sub of (d || "").split("M").slice(1)) {
    const pts = [...sub.matchAll(/(-?\d+\.?\d*),(-?\d+\.?\d*)/g)].map((m) => [+m[1], +m[2]]);
    if (pts.length >= 3) rings.push(pts);
  }
  rings.sort((a, b) => Math.abs(ringArea(b)) - Math.abs(ringArea(a)));
  const pieces = [];
  for (const r of rings) {
    const host = pieces.find((p) => inRing(r[0], p.outer) && inRing(r[Math.floor(r.length / 2)], p.outer));
    if (host) host.holes.push(r); else pieces.push({ outer: r, holes: [] });
  }
  return pieces;
}
const inPieces = (p, pieces) => pieces.some((pc) => inRing(p, pc.outer) && !pc.holes.some((h) => inRing(p, h)));
function piecesBBox(pieces) {
  let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
  for (const pc of pieces) for (const [x, y] of pc.outer) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
  return { x0, y0, x1, y1, w: x1 - x0, h: y1 - y0 };
}
function bestLabelPoint(pieces) {
  let best = null;
  for (const pc of pieces) {
    const p = polylabel([pc.outer, ...pc.holes], 0.5);
    if (!best || p.distance > best.distance) best = { x: p[0], y: p[1], distance: p.distance };
  }
  return best;
}

// ---------- lưới chướng ngại + đặt nhãn ----------
class Placer {
  constructor() { this.g = new Uint8Array(W * H); }
  mark(b, bit, pad = 0) {
    for (let y = Math.max(0, Math.floor(b.y0 - pad)); y <= Math.min(H - 1, Math.ceil(b.y1 + pad)); y++)
      for (let x = Math.max(0, Math.floor(b.x0 - pad)); x <= Math.min(W - 1, Math.ceil(b.x1 + pad)); x++) this.g[y * W + x] |= bit;
  }
  markDisc(cx, cy, r, bit) {
    for (let y = Math.max(0, Math.floor(cy - r)); y <= Math.min(H - 1, Math.ceil(cy + r)); y++)
      for (let x = Math.max(0, Math.floor(cx - r)); x <= Math.min(W - 1, Math.ceil(cx + r)); x++)
        if ((x + 0.5 - cx) ** 2 + (y + 0.5 - cy) ** 2 <= r * r) this.g[y * W + x] |= bit;
  }
  markPieces(pieces, bit) {
    const bb = piecesBBox(pieces);
    const cells = [];
    for (let y = Math.max(0, Math.floor(bb.y0)); y <= Math.min(H - 1, Math.ceil(bb.y1)); y++)
      for (let x = Math.max(0, Math.floor(bb.x0)); x <= Math.min(W - 1, Math.ceil(bb.x1)); x++)
        if (inPieces([x + 0.5, y + 0.5], pieces)) { this.g[y * W + x] |= bit; cells.push([x + 0.5, y + 0.5]); }
    return cells;
  }
  free(b, mask, pad = 0) {
    if (b.x0 - pad < 1 || b.y0 - pad < 1 || b.x1 + pad > W - 1 || b.y1 + pad > H - 1) return false;
    for (let y = Math.floor(b.y0 - pad); y <= Math.ceil(b.y1 + pad); y++)
      for (let x = Math.floor(b.x0 - pad); x <= Math.ceil(b.x1 + pad); x++) if (this.g[y * W + x] & mask) return false;
    return true;
  }
}
const textBox = (cx, cy, text, fs) => { const w = [...text].length * fs * 0.56 + 2, h = fs * 1.2; return { x0: cx - w / 2, y0: cy - h / 2, x1: cx + w / 2, y1: cy + h / 2 }; };
const boxPts = (b) => { const mx = (b.x0 + b.x1) / 2, my = (b.y0 + b.y1) / 2; return [[b.x0, b.y0], [b.x1, b.y0], [b.x1, b.y1], [b.x0, b.y1], [mx, b.y0], [mx, b.y1], [b.x0, my], [b.x1, my]]; };
const boxInside = (b, pieces) => boxPts(b).every((p) => inPieces(p, pieces));

// đặt nhãn bên trong vùng; trả {cx,cy,fs,box} hoặc null
function placeInside(P, pieces, text, fs0, { mask = 3, minFs = fs0 - 1, step = 2 } = {}) {
  if (!pieces.length) return null;
  const lp = bestLabelPoint(pieces), bb = piecesBBox(pieces);
  for (let fs = fs0; fs >= minFs; fs -= 1) {
    const test = (cx, cy) => { const b = textBox(cx, cy, text, fs); return boxInside(b, pieces) && P.free(b, mask) ? { cx, cy, fs, box: b } : null; };
    let r = test(lp.x, lp.y);
    if (r) return r;
    const cands = [];
    for (let y = Math.max(1, Math.floor(bb.y0)); y <= Math.min(H - 1, bb.y1); y += step)
      for (let x = Math.max(1, Math.floor(bb.x0)); x <= Math.min(W - 1, bb.x1); x += step)
        if (inPieces([x, y], pieces)) cands.push([x, y, (x - lp.x) ** 2 + (y - lp.y) ** 2]);
    cands.sort((a, b) => a[2] - b[2]);
    for (const [x, y] of cands) { r = test(x, y); if (r) return r; }
  }
  return null;
}
// tâm nhãn nằm trong vùng, hộp chữ có thể lấn nhẹ ra ngoài vùng nhưng không chồng nhãn khác
function placeCenterIn(P, pieces, text, fs, mask = 3) {
  const lp = bestLabelPoint(pieces), bb = piecesBBox(pieces), cands = [];
  for (let y = Math.max(1, Math.floor(bb.y0)); y <= Math.min(H - 1, bb.y1); y += 2)
    for (let x = Math.max(1, Math.floor(bb.x0)); x <= Math.min(W - 1, bb.x1); x += 2)
      if (inPieces([x, y], pieces)) cands.push([x, y, (x - lp.x) ** 2 + (y - lp.y) ** 2]);
  cands.sort((a, b) => a[2] - b[2]);
  for (const [x, y] of cands) { const b = textBox(x, y, text, fs); if (P.free(b, mask)) return { cx: x, cy: y, fs, box: b }; }
  return null;
}
// đặt nhãn gần một điểm ở chỗ trống bất kỳ trong khung
function placeNear(P, cx0, cy0, text, fs, mask = 3) {
  const cands = [];
  for (let y = 4; y < H - 4; y += 2) for (let x = 4; x < W - 4; x += 2) cands.push([x, y, (x - cx0) ** 2 + (y - cy0) ** 2]);
  cands.sort((a, b) => a[2] - b[2]);
  for (const [x, y] of cands) { const b = textBox(x, y, text, fs); if (P.free(b, mask)) return { cx: x, cy: y, fs, box: b }; }
  return null;
}
const textEl = (cls, p, text, extra = "") => `<text class="${cls}" x="${num(p.cx)}" y="${num(p.cy + p.fs * 0.35)}" font-size="${p.fs}"${extra}>${esc(text)}</text>`;

// ---------- dữ liệu ----------
const load = (f) => JSON.parse(fs.readFileSync(path.join(DATA, f), "utf8"));
let _countries = null;
function countries() {
  if (_countries) return _countries;
  const topo = load("countries-50m.json");
  const fc = tc.feature(topo, topo.objects.countries);
  fc.features = fc.features.map(rewind);
  return (_countries = fc.features);
}
const datasets = {};
function dataset(key) {
  if (datasets[key]) return datasets[key];
  const file = key === "vn" ? "vn34.geojson" : "jp47.geojson";
  const fc = load(file);
  fc.features = fc.features.map(rewind);
  const topo = ts.topology({ p: fc }, 1e5);
  const geoms = topo.objects.p.geometries;
  const nb = tc.neighbors(geoms);
  return (datasets[key] = { feats: fc.features, topo, geoms, nb, country: key === "vn" ? "Vietnam" : "Japan" });
}
const findCountry = (name) => {
  const k = strip(name);
  return countries().find((f) => strip(f.properties.name) === k || strip(VN_NAMES[f.properties.name] || "") === k);
};
const cName = (f, spec) => spec.labels?.[f.properties.name] ?? VN_NAMES[f.properties.name] ?? f.properties.name;

// bỏ lãnh thổ hải ngoại: giữ đa giác gần mảnh lớn nhất
function mainParts(f, keepAll, near = 0.17) {
  if (keepAll || f.geometry.type !== "MultiPolygon") return f;
  const parts = f.geometry.coordinates.map((c) => ({ c, f: { type: "Feature", geometry: { type: "Polygon", coordinates: c } } }));
  parts.forEach((p) => { p.area = geoArea(p.f); p.cen = geoCentroid(p.f); });
  const big = parts.reduce((a, b) => (b.area > a.area ? b : a));
  const keep = parts.filter((p) => p === big || (near > 0 && geoDistance(p.cen, big.cen) < near) || p.area > big.area * 0.2);
  return { ...f, geometry: { type: "MultiPolygon", coordinates: keep.map((p) => p.c) } };
}

// ---------- dựng một bản đồ ----------
function renderMap(spec) {
  const report = [];
  const warn = (m) => report.push(m);
  const P = new Placer();
  const labelsOut = [];
  const layers = [];
  const legend = [{ cls: "land", text: "Đất liền" }, { cls: "sea", text: "Biển" }];

  const type = spec.type || (spec.dataset ? "province" : "country");
  let ds = null, mentionedIdx = [], keep = new Set(), hlFeats = [], hl2Feats = [];
  let box;

  if (type === "province") {
    ds = dataset(spec.dataset);
    for (const name of spec.mentioned || []) {
      const k = strip(name), kj = normJP(name);
      const i = ds.feats.findIndex((f) => strip(f.properties.name) === k || f.properties.name_ja === name || (spec.dataset === "jp" && normJP(f.properties.name) === kj));
      if (i < 0) throw new Error(`Không thấy tỉnh "${name}" trong ${spec.dataset}. Tên có sẵn: ${ds.feats.map((f) => f.properties.name).join(", ")}`);
      mentionedIdx.push(i);
    }
    keep = new Set(mentionedIdx);
    for (const i of mentionedIdx) ds.nb[i].forEach((j) => keep.add(j));
    hlFeats = mentionedIdx.map((i) => ds.feats[i]);
    const m = spec.margin ?? (spec.dataset === "vn" ? 0.47 : 0.35);
    const [w, s, e, n] = unionBounds(hlFeats.map((f) => mainParts(f, spec.keepAll, 0)));
    box = spec.box || [w - m, s - m, e + m, n + m];
  } else {
    hlFeats = (spec.highlight || []).map((n) => { const f = findCountry(n); if (!f) throw new Error(`Không thấy nước "${n}"`); return mainParts(f, spec.keepAll); });
    hl2Feats = (spec.highlight2 || []).map((n) => { const f = findCountry(n); if (!f) throw new Error(`Không thấy nước "${n}"`); return mainParts(f, spec.keepAll); });
    const [w, s, e, n] = unionBounds([...hlFeats, ...hl2Feats]);
    const dx = e - w, dy = n - s;
    const mx = spec.box ? 0 : Math.max(dx * 0.12, dx < 5 ? dx * 0.6 : 0, 1.0), my = spec.box ? 0 : Math.max(dy * 0.12, dy < 5 ? dy * 0.6 : 0, 1.0);
    box = spec.box || [w - mx, s - my, e + mx, n + my];
  }

  // phép chiếu
  let proj;
  if (type === "world") {
    proj = geoNaturalEarth1().fitExtent([[0, 0], [W, H]], { type: "Sphere" });
  } else {
    const [w, s, e, n] = box;
    proj = geoMercator().fitExtent([[0, 0], [W, H]], { type: "MultiPoint", coordinates: [[w, s], [w, n], [e, n], [e, s]] });
  }
  proj.clipExtent([[0, 0], [W, H]]);
  const gen = geoPath(proj).digits(1);
  const D = (g) => gen(g) || "";
  const FC = (feats) => ({ type: "FeatureCollection", features: feats });

  layers.push(`<rect class="sea" width="${W}" height="${H}"/>`);
  const all = countries();
  const hlNames = new Set([...hlFeats, ...hl2Feats].map((f) => f.properties.name));
  const dsCountry = ds?.country;
  const parentPieces = [];

  if (type === "province") {
    // nước láng giềng (xám), trừ nước của bộ dữ liệu
    const others = all.filter((f) => f.properties.name !== dsCountry);
    const dFc = D(FC(others));
    if (dFc) { layers.push(`<path class="fc" d="${dFc}"/>`); legend.push({ cls: "fc", text: "Nước láng giềng" }); }
    // tỉnh không thuộc nhóm giữ: một path đất liền
    const rest = ds.feats.filter((_, i) => !keep.has(i) || !mentionedIdx.includes(i)).filter((_, i) => true);
    const landFeats = ds.feats.filter((_, i) => !mentionedIdx.includes(i));
    const dLand = D(FC(landFeats));
    if (dLand) layers.push(`<path class="land" d="${dLand}" style="stroke:none"/>`);
    const dHl = D(FC(hlFeats));
    layers.push(`<path class="hl" d="${dHl}" style="stroke:none"/>`);
    hlFeats.forEach((f) => parentPieces.push(...piecesFromPath(D(f))));
    // đường biên nhóm giữ
    const idx = new Map(ds.geoms.map((g, i) => [g, i]));
    const mesh = tc.mesh(ds.topo, ds.topo.objects.p, (a, b) => (a === b ? keep.has(idx.get(a)) : keep.has(idx.get(a)) || keep.has(idx.get(b))));
    layers.push(`<path class="prov" d="${D(mesh)}"/>`);
    legend.push({ cls: "hl", text: spec.hlLegend || `Nơi được nhắc: ${mentionedIdx.map((i) => spec.labels?.[ds.feats[i].properties.name] ?? ds.feats[i].properties.name).join(", ")}` });
  } else if (type === "world") {
    const dLand = D(FC(all.filter((f) => !hlNames.has(f.properties.name))));
    layers.push(`<path class="land" d="${dLand}"/>`);
    if (hlFeats.length) layers.push(`<path class="hl" d="${D(FC(hlFeats))}"/>`);
    if (hl2Feats.length) layers.push(`<path class="hl2" d="${D(FC(hl2Feats))}"/>`);
    legend.push({ cls: "hl", text: spec.hlLegend || hlFeats.map((f) => cName(f, spec)).join(", ") });
    if (hl2Feats.length) legend.push({ cls: "hl2", text: spec.hl2Legend || hl2Feats.map((f) => cName(f, spec)).join(", ") });
  } else {
    const others = all.filter((f) => !hlNames.has(f.properties.name));
    layers.push(`<path class="land" d="${D(FC(others))}"/>`);
    if (hlFeats.length) layers.push(`<path class="hl" d="${D(FC(hlFeats))}"/>`);
    if (hl2Feats.length) layers.push(`<path class="hl2" d="${D(FC(hl2Feats))}"/>`);
    [...hlFeats].forEach((f) => parentPieces.push(...piecesFromPath(D(f))));
    legend.push({ cls: "hl", text: spec.hlLegend || hlFeats.map((f) => cName(f, spec)).join(", ") });
    if (hl2Feats.length) legend.push({ cls: "hl2", text: spec.hl2Legend || hl2Feats.map((f) => cName(f, spec)).join(", ") });
  }

  // vùng đỏ đậm
  const reds = [];
  for (const r of spec.red || []) {
    let feats;
    if (r.file) feats = readFeatures(path.resolve(r.file), r.where);
    else if (r.province && ds) { const i = ds.feats.findIndex((f) => strip(f.properties.name) === strip(r.province)); if (i < 0) throw new Error(`Không thấy "${r.province}"`); feats = [ds.feats[i]]; }
    else throw new Error("red cần file hoặc province");
    const d = D(FC(feats));
    if (!d) { warn(`vùng đỏ "${r.label || r.name}" nằm ngoài khung`); continue; }
    const pieces = piecesFromPath(d);
    const bb = piecesBBox(pieces);
    reds.push({ r, d, pieces, bb, label: r.label || r.name, tiny: Math.max(bb.w, bb.h) < 3 });
  }
  for (const rd of reds) {
    layers.push(`<path class="hg" d="${rd.d}"/>`);
    rd.cells = P.markPieces(rd.pieces, 2);
    if (rd.tiny) {
      const cx = (rd.bb.x0 + rd.bb.x1) / 2, cy = (rd.bb.y0 + rd.bb.y1) / 2;
      rd.center = [cx, cy];
      layers.push(`<circle class="hgr" cx="${num(cx)}" cy="${num(cy)}" r="9"/>`);
      P.markDisc(cx, cy, 11, 1);
      rd.cells = [[cx, cy]];
    }
  }
  if (reds.length) {
    legend.push({ cls: "hg", text: reds.map((x) => x.label).join(", ") });
    if (reds.some((x) => x.tiny)) legend.push({ cls: "hgr", text: "Vòng đỏ: đánh dấu vùng quá nhỏ" });
  }

  // sông
  for (const rv of spec.rivers || []) {
    const feats = readFeatures(path.resolve(rv.file), rv.where);
    const d = D(FC(feats));
    if (!d) { warn(`sông "${rv.name}" nằm ngoài khung`); continue; }
    layers.push(`<path class="river" d="${d}"/>`);
    rv.__d = d;
  }
  if ((spec.rivers || []).some((r) => r.__d)) legend.push({ cls: "river", text: "Sông" });

  // chấm vị trí
  const dots = [];
  for (const dt of spec.dots || []) {
    const p = proj([dt.lon, dt.lat]);
    if (!p || p[0] < 0 || p[0] > W || p[1] < 0 || p[1] > H) { warn(`chấm "${dt.name || ""}" nằm ngoài khung, bỏ`); continue; }
    if (reds.length) {
      const host = reds.find((rd) => inPieces(p, rd.pieces));
      if (!host) { warn(`chấm "${dt.name || ""}" nằm ngoài vùng đỏ, bỏ`); continue; }
      if (Math.min(host.bb.w, host.bb.h) <= 8) { warn(`chấm "${dt.name || ""}" bị bỏ vì vùng đỏ quá nhỏ`); continue; }
    }
    dots.push(p);
  }
  for (const p of dots) {
    if (!reds.length) layers.push(`<circle class="mkh" cx="${num(p[0])}" cy="${num(p[1])}" r="7"/>`);
    layers.push(`<circle class="mk" cx="${num(p[0])}" cy="${num(p[1])}" r="4"/>`);
    P.markDisc(p[0], p[1], 7, 1);
  }
  if (dots.length) legend.push({ cls: "mk", text: spec.dotLegend || "Vị trí gần đúng" });

  // ----- nhãn: (2) đỏ -> (3) vùng được nhắc -> (4) tỉnh giáp ranh -> (5) nước -> (6) biển/sông -----
  const redFs = 13 * 0.75;
  for (const rd of reds) {
    let pl = null, line = "";
    if (Math.min(rd.bb.w, rd.bb.h) >= 26) pl = placeInside(P, rd.pieces, rd.label, redFs, { mask: 1, minFs: redFs });
    if (!pl) {
      const sub = rd.cells.filter((_, i) => i % (rd.cells.length > 600 ? 3 : 1) === 0);
      const cands = [];
      for (let y = 4; y < H - 4; y += 2) for (let x = 4; x < W - 4; x += 2) {
        let dmin = 1e9; for (const [cx, cy] of sub) { const dd = (cx - x) ** 2 + (cy - y) ** 2; if (dd < dmin) dmin = dd; }
        cands.push([x, y, Math.sqrt(dmin)]);
      }
      cands.sort((a, b) => a[2] - b[2]);
      let chosen = null;
      for (const [x, y, dist] of cands.slice(0, 6000)) {
        const b = textBox(x, y, rd.label, redFs);
        if (!P.free(b, 3, 2)) continue;
        const pen = parentPieces.length && !boxInside(b, parentPieces) ? 25 : 0;
        if (!chosen || dist + pen < chosen.score) chosen = { cx: x, cy: y, fs: redFs, box: b, score: dist + pen, dist };
        if (pen === 0) break;
      }
      pl = chosen;
      if (pl && Math.max(rd.bb.w, rd.bb.h) < 12) {
        let best = null; for (const [cx, cy] of rd.cells) { const dd = (cx - pl.cx) ** 2 + (cy - pl.cy) ** 2; if (!best || dd < best.dd) best = { cx, cy, dd }; }
        line = `<line class="hgl" x1="${num(pl.cx)}" y1="${num(pl.cy)}" x2="${num(best.cx)}" y2="${num(best.cy)}"/>`;
      }
    }
    if (!pl) { warn(`không đặt được nhãn đỏ "${rd.label}"`); continue; }
    if (line) labelsOut.push(line);
    labelsOut.push(textEl("lg", pl, rd.label));
    P.mark(pl.box, 1, 3);
  }

  const place = (pieces, text, fs, cls, { force = false, small = true } = {}) => {
    if (!pieces.length) return null;
    const lp = bestLabelPoint(pieces);
    let pl = null;
    if (lp.distance < 6 && small) pl = placeNear(P, lp.x, lp.y, text, fs);
    else pl = placeInside(P, pieces, text, fs, { mask: 3, minFs: fs - 1 });
    if (!pl && force) { pl = placeCenterIn(P, pieces, text, fs - 1) || placeNear(P, lp.x, lp.y, text, fs - 1); if (pl) warn(`nhãn "${text}" lấn ra ngoài vùng (chật)`); }
    if (!pl && force) { pl = { cx: lp.x, cy: lp.y, fs: Math.min(fs, 11), box: textBox(lp.x, lp.y, text, Math.min(fs, 11)) }; warn(`nhãn "${text}" đặt cưỡng bức (không đủ chỗ)`); }
    if (!pl) return null;
    labelsOut.push(textEl(cls, pl, text));
    P.mark(pl.box, 1, 1);
    return pl;
  };

  if (type === "province") {
    for (const i of mentionedIdx) {
      const f = ds.feats[i], nm = spec.labels?.[f.properties.name] ?? f.properties.name;
      if (!place(piecesFromPath(D(f)), nm, 13, "lh", { force: true })) warn(`mất nhãn tỉnh được nhắc "${nm}" (ngoài khung)`);
    }
    for (const i of [...keep].filter((j) => !mentionedIdx.includes(j))) {
      const f = ds.feats[i], nm = spec.labels?.[f.properties.name] ?? f.properties.name;
      const pieces = piecesFromPath(D(f));
      if (!pieces.length) continue;
      if (!place(pieces, nm, 10.5, "ln", { force: true })) warn(`mất nhãn tỉnh giáp ranh "${nm}"`);
    }
    for (const f of all.filter((c) => c.properties.name !== dsCountry)) {
      const pieces = piecesFromPath(D(f));
      if (!pieces.length || Math.min(piecesBBox(pieces).w, piecesBBox(pieces).h) < 18) continue;
      place(pieces, cName(f, spec), 10.5, "ln", { small: false });
    }
  } else if (type === "country") {
    for (const f of [...hlFeats, ...hl2Feats]) {
      const pieces = piecesFromPath(D(f));
      if (!place(pieces, cName(f, spec), 13, "lh", { force: true })) warn(`mất nhãn nước "${cName(f, spec)}"`);
    }
    for (const f of all.filter((c) => !hlNames.has(c.properties.name))) {
      const pieces = piecesFromPath(D(f));
      if (!pieces.length || Math.min(piecesBBox(pieces).w, piecesBBox(pieces).h) < 18) continue;
      place(pieces, cName(f, spec), 10.5, "ln", { small: false });
    }
  } else if (type === "world") {
    for (const f of [...hlFeats, ...hl2Feats]) place(piecesFromPath(D(f)), cName(f, spec), 11, "lh", { force: true });
  }
  for (const s of spec.seas || []) {
    const p = proj([s.lon, s.lat]);
    if (!p) continue;
    const pl = placeNear(P, p[0], p[1], s.name, 10.5);
    if (!pl || Math.hypot(pl.cx - p[0], pl.cy - p[1]) > 60) { warn(`bỏ nhãn biển "${s.name}"`); continue; }
    labelsOut.push(textEl("ls", pl, s.name));
    P.mark(pl.box, 1, 1);
  }
  for (const rv of (spec.rivers || []).filter((r) => r.__d)) {
    const pts = [...rv.__d.matchAll(/(-?\d+\.?\d*),(-?\d+\.?\d*)/g)].map((m) => [+m[1], +m[2]]);
    if (pts.length < 2) continue;
    const mid = Math.floor(pts.length / 2), [x1, y1] = pts[Math.max(0, mid - 2)], [x2, y2] = pts[Math.min(pts.length - 1, mid + 2)];
    let ang = (Math.atan2(y2 - y1, x2 - x1) * 180) / Math.PI;
    if (ang > 90) ang -= 180; if (ang < -90) ang += 180;
    const nm = rv.label || rv.name;
    const pl = placeNear(P, pts[mid][0], pts[mid][1] - 7, nm, 10);
    if (!pl) { warn(`bỏ nhãn sông "${nm}"`); continue; }
    labelsOut.push(textEl("lr", pl, nm, ` transform="rotate(${num(ang)} ${num(pl.cx)} ${num(pl.cy)})"`));
    P.mark(pl.box, 1, 1);
  }

  const alt = spec.alt || spec.caption || "Bản đồ";
  const svg = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(alt)}">${layers.join("")}${labelsOut.join("")}</svg>`;
  const lg = legend.map((l) => `<span><i class="sw ${l.cls}"></i>${esc(l.text)}</span>`).join("");
  const figure = `<figure class="map">${svg}<figcaption>${esc(spec.caption || "")}</figcaption><div class="legend">${lg}</div></figure>`;
  return { id: spec.id, figure, svg, bytes: Buffer.byteLength(figure), report };
}

// ---------- chạy ----------
if (!SPEC || !OUT) { console.error("Cách dùng: node render.mjs spec.json out.json [thư_mục_dữ_liệu]"); process.exit(2); }
const spec = JSON.parse(fs.readFileSync(SPEC, "utf8"));
const list = Array.isArray(spec) ? spec : spec.maps;
const maps = [];
for (const s of list) {
  const t0 = Date.now();
  try {
    const m = renderMap(s);
    m.ms = Date.now() - t0;
    maps.push(m);
    console.log(`ok ${s.id}: ${m.bytes} B, ${m.ms} ms${m.report.length ? " | " + m.report.join("; ") : ""}`);
  } catch (e) {
    console.log(`LỖI ${s.id}: ${e.message}`);
    maps.push({ id: s.id, error: e.message });
  }
}
fs.writeFileSync(OUT, JSON.stringify({ css: CSS, maps }));
