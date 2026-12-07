// check_news.mjs - kiểm tra news.json trước khi dựng trang (chỉ dùng thư viện chuẩn của Node, không cần npm install)
// Dùng: node check_news.mjs news.json [out.json | spec.json]
//   news.json : nội dung tin (cú pháp trong README.md, mục "build_page.mjs")
//   tham số 2 (tùy chọn): kết quả của render.mjs (out.json) hoặc spec.json, để kiểm tra id bản đồ
// In MỘT dòng JSON: {ok, errors:[...], warnings:[...], stats:{...}}. Thoát với mã 1 nếu có lỗi (errors).
// errors = vi phạm quy tắc cứng, phải sửa rồi chạy lại. warnings = nên xem lại, không bắt buộc sửa.
import { readFileSync } from "node:fs";

const [, , newsPath, mapsPath] = process.argv;
if (!newsPath) {
  console.error("Dùng: node check_news.mjs news.json [out.json|spec.json]");
  process.exit(2);
}

const errors = [];
const warnings = [];
const stats = {};
const done = () => {
  console.log(JSON.stringify({ ok: errors.length === 0, errors, warnings, stats }));
  process.exit(errors.length ? 1 : 0);
};

let news;
try {
  news = JSON.parse(readFileSync(newsPath, "utf8"));
} catch (e) {
  errors.push("news.json không đọc được: " + e.message);
  done();
}

// ---- Hằng số theo quy tắc của tác vụ ----
const LIMITS = { 1: 5, 2: 5, 3: 5, 4: 10 }; // số tin tối đa mỗi nhóm
const MAX_TOTAL = 25;
const WINDOW_HOURS = 12;
const MAX_WORDS = 30; // tối đa từ mỗi câu (không tính IPA)
const SITES = {
  "vnexpress.net": "VnExpress",
  "businessinsider.jp": "Business Insider Japan",
  "newsweekjapan.jp": "Newsweek Japan",
  "itmedia.co.jp": "ITmedia",
  "tuoitre.vn": "Tuổi Trẻ",
  "cafef.vn": "CafeF",
  "gigazine.net": "GIGAZINE",
  "techcrunch.com": "TechCrunch",
};
const NAMES = new Set(Object.values(SITES));

// ---- Hàm phụ ----
const stripIPA = (s) => String(s ?? "").replace(/\/[^\/\d]+\//g, " ").replace(/\s+/g, " ").trim();
// Tách câu sau . ! ? (không tách sau TP. Dr. Mr. Ms. St. No.)
const splitSentences = (s) =>
  stripIPA(s)
    .split(/(?<=[.!?])(?<!\bTP\.)(?<!\bDr\.)(?<!\bMr\.)(?<!\bMs\.)(?<!\bSt\.)(?<!\bNo\.)\s+/)
    .map((x) => x.trim())
    .filter(Boolean);
const words = (s) => s.split(/\s+/).filter((t) => /[\p{L}\p{N}]/u.test(t));

function parseRun(runAt) {
  const m = /(\d{1,2})\/(\d{1,2})\/(\d{4})\s+(\d{1,2}):(\d{2})/.exec(String(runAt ?? ""));
  if (!m) return null;
  const [d, mo, y, h, mi] = m.slice(1).map(Number);
  return { y, mo, d, h, mi, ms: Date.UTC(y, mo - 1, d, h, mi) };
}
function parsePub(time, run) {
  const m = /(\d{1,2})\/(\d{1,2})\s+(\d{1,2}):(\d{2})/.exec(String(time ?? ""));
  if (!m || !run) return null;
  const [d, mo, h, mi] = m.map(Number).slice(1);
  let ms = Date.UTC(run.y, mo - 1, d, h, mi);
  if (ms - run.ms > 31 * 86400000) ms = Date.UTC(run.y - 1, mo - 1, d, h, mi); // chạy đầu tháng 1, bài tháng 12
  return ms;
}
function hostOf(url) {
  try {
    const u = new URL(url);
    return u.protocol === "https:" ? u.hostname.toLowerCase() : null;
  } catch {
    return null;
  }
}
function siteOfHost(host) {
  if (!host) return null;
  for (const d of Object.keys(SITES)) if (host === d || host.endsWith("." + d)) return d;
  return null;
}

// ---- Kiểm tra phần đầu ----
const run = parseRun(news.runAt);
if (!run) errors.push('runAt phải có dạng "7/12/2026 17:07 (giờ Tokyo)" (ngày/tháng/năm giờ:phút)');
if (news.kind !== "sáng" && news.kind !== "tối") errors.push('kind phải là "sáng" hoặc "tối"');
if (run && (news.kind === "sáng" || news.kind === "tối")) {
  const expect = run.h < 13 ? "sáng" : "tối"; // trước 13:00 là sáng
  if (news.kind !== expect) errors.push(`kind là "${news.kind}" nhưng giờ chạy ${run.h}:${String(run.mi).padStart(2, "0")} phải là "${expect}"`);
}
if (!Array.isArray(news.footer) || news.footer.length === 0) warnings.push("footer trống: cần ghi nguồn dữ liệu và giấy phép bản đồ");

const items = Array.isArray(news.items) ? news.items : [];
if (!Array.isArray(news.items)) errors.push("items phải là một mảng");

// ---- Id bản đồ có sẵn ----
let mapIds = null; // Map id -> true nếu dựng được, false nếu lỗi
if (mapsPath && mapsPath !== "-") {
  try {
    const j = JSON.parse(readFileSync(mapsPath, "utf8"));
    mapIds = new Map();
    if (Array.isArray(j)) for (const m of j) mapIds.set(m.id, true);
    else for (const m of j.maps || []) mapIds.set(m.id, !m.error && !!m.figure);
  } catch (e) {
    warnings.push("không đọc được tệp bản đồ để kiểm tra id: " + e.message);
  }
}

// ---- Kiểm tra từng tin ----
const counts = { 1: 0, 2: 0, 3: 0, 4: 0 };
const seenUrls = new Map();
const usedMaps = new Map();
let prevGroup = 0;
let prevTime = null;
let maxWordsSeen = 0;

items.forEach((it, idx) => {
  const no = idx + 1;
  const tag = `tin ${no}`;
  const g = Number(it.group);
  if (![1, 2, 3, 4].includes(g)) {
    errors.push(`${tag}: group phải là 1-4`);
    return;
  }
  counts[g] += 1;
  if (g < prevGroup) errors.push(`${tag}: nhóm ${g} đứng sau nhóm ${prevGroup} (phải sắp theo nhóm 1, 2, 3, 4)`);
  if (![1, 2, 3].includes(Number(it.priority))) errors.push(`${tag}: priority phải là 1-3`);
  if (!String(it.title ?? "").trim()) errors.push(`${tag}: thiếu title`);
  else if (String(it.title).length > 160) warnings.push(`${tag}: tiêu đề dài ${String(it.title).length} ký tự`);

  // nguồn
  const srcs = Array.isArray(it.sources) ? it.sources : [];
  if (!srcs.length) errors.push(`${tag}: thiếu sources`);
  let newest = null;
  for (const s of srcs) {
    const host = hostOf(s.url);
    const site = siteOfHost(host);
    if (!host) errors.push(`${tag}: url không hợp lệ hoặc không phải https: ${s.url}`);
    else if (!site) errors.push(`${tag}: ${host} không thuộc 8 trang được phép`);
    if (!NAMES.has(s.name)) errors.push(`${tag}: tên nguồn "${s.name}" không nằm trong 8 trang được phép`);
    else if (site && SITES[site] !== s.name) warnings.push(`${tag}: tên nguồn "${s.name}" không khớp tên miền ${host}`);
    if (s.url) {
      if (seenUrls.has(s.url)) errors.push(`${tag}: url trùng với tin ${seenUrls.get(s.url)}`);
      else seenUrls.set(s.url, no);
    }
    const pub = parsePub(s.time, run);
    if (pub == null) {
      errors.push(`${tag}: giờ đăng "${s.time}" phải có dạng "7/12 16:10" (ngày/tháng giờ:phút, giờ Tokyo)`);
    } else if (run) {
      const diffH = (run.ms - pub) / 3600000;
      if (diffH > WINDOW_HOURS) errors.push(`${tag}: ${s.name} đăng cách giờ chạy ${diffH.toFixed(1)} giờ (quá ${WINDOW_HOURS} giờ)`);
      else if (diffH < -0.1) errors.push(`${tag}: ${s.name} có giờ đăng sau giờ chạy`);
      if (newest == null || pub > newest) newest = pub;
    }
  }
  // thứ tự giờ trong nhóm: mới nhất trước
  if (newest != null) {
    if (g === prevGroup && prevTime != null && newest > prevTime) errors.push(`${tag}: mới hơn tin trước trong cùng nhóm (phải xếp mới nhất trước)`);
    prevTime = newest;
  }
  prevGroup = g;

  // nội dung
  const checkSentences = (text, label, min, max) => {
    const sents = splitSentences(text);
    if (sents.length < min || sents.length > max)
      errors.push(`${tag}: ${label} có ${sents.length} câu, cần ${min === max ? "đúng " + min : min + "-" + max} câu`);
    sents.forEach((s, i) => {
      const w = words(s).length;
      if (w > maxWordsSeen) maxWordsSeen = w;
      if (w > MAX_WORDS) errors.push(`${tag}: ${label}, câu ${i + 1} dài ${w} từ (tối đa ${MAX_WORDS})`);
      if (!/\.$/.test(s)) errors.push(`${tag}: ${label}, câu ${i + 1} không kết thúc bằng dấu chấm`);
    });
    if (/;/.test(String(text))) errors.push(`${tag}: ${label} có dấu chấm phẩy`);
    if (/trọng âm theo quy tắc chung|chưa kiểm chứng/i.test(String(text))) errors.push(`${tag}: ${label} có chú thích mức chắc chắn của phiên âm (không được ghi)`);
    return sents;
  };
  let allText = "";
  if (it.common) {
    allText = String(it.common);
    checkSentences(it.common, "common", 4, 5);
    const extras = Array.isArray(it.extra) ? it.extra : [];
    for (const e of extras) {
      if (!srcs.some((s) => s.name === e.src)) errors.push(`${tag}: extra của "${e.src}" nhưng tin không có nguồn này`);
      checkSentences(e.text, `extra ${e.src}`, 1, 2);
    }
    if (srcs.length < 2) warnings.push(`${tag}: có common nhưng chỉ ${srcs.length} nguồn (tin gộp cần ít nhất 2 báo)`);
  } else if (it.summary) {
    allText = String(it.summary);
    checkSentences(it.summary, "summary", 5, 5);
    if (srcs.length >= 2) warnings.push(`${tag}: nhiều nguồn nhưng dùng summary (nên dùng common và extra)`);
  } else {
    errors.push(`${tag}: thiếu summary (tin một báo) hoặc common (tin gộp)`);
  }

  // chi tiết cụ thể (ước lượng): số, tên riêng, từ viết hoa không đứng đầu câu
  if (allText) {
    const sents = splitSentences(allText);
    const nums = new Set((stripIPA(allText).match(/\d+(?:[.,]\d+)*/g) || []).map((x) => x));
    const caps = new Set();
    for (const s of sents) {
      const toks = words(s).slice(1);
      for (const t of toks) {
        const c = t.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, "");
        if (/^\p{Lu}/u.test(c) && c.length >= 2) caps.add(c);
      }
    }
    if (nums.size + caps.size < 2) warnings.push(`${tag}: có thể thiếu chi tiết cụ thể (cần ít nhất 2 số, tên hoặc ngày)`);
  }

  // bản đồ
  const ids = Array.isArray(it.maps) ? it.maps : it.maps ? [it.maps] : [];
  for (const id of ids) {
    if (usedMaps.has(id)) warnings.push(`${tag}: bản đồ "${id}" cũng dùng ở tin ${usedMaps.get(id)}`);
    else usedMaps.set(id, no);
    if (mapIds) {
      if (!mapIds.has(id)) warnings.push(`${tag}: bản đồ "${id}" không có trong tệp bản đồ (sẽ bị bỏ)`);
      else if (mapIds.get(id) === false) warnings.push(`${tag}: bản đồ "${id}" dựng lỗi (sẽ bị bỏ)`);
    }
  }
});

// ---- Số lượng ----
for (const g of [1, 2, 3, 4]) {
  if (counts[g] > LIMITS[g]) errors.push(`nhóm ${g} có ${counts[g]} tin, tối đa ${LIMITS[g]}`);
  else if (counts[g] < LIMITS[g]) warnings.push(`nhóm ${g} chỉ có ${counts[g]}/${LIMITS[g]} tin (trang sẽ tự ghi dòng báo thiếu)`);
}
if (items.length > MAX_TOTAL) errors.push(`tổng ${items.length} tin, tối đa ${MAX_TOTAL}`);
if (mapIds) for (const id of mapIds.keys()) if (!usedMaps.has(id)) warnings.push(`bản đồ "${id}" đã dựng nhưng không tin nào dùng`);

stats.items = items.length;
stats.perGroup = [counts[1], counts[2], counts[3], counts[4]];
stats.maxWordsInSentence = maxWordsSeen;
stats.mapsUsed = usedMaps.size;
done();
