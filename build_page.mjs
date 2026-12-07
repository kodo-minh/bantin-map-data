// build_page.mjs - dựng trang bản tin (một cột cuộn dọc, chỉ chế độ tối)
// Dùng: node build_page.mjs news.json maps_out.json page.html
//   news.json   : nội dung tin (cú pháp trong README.md, mục "build_page.mjs")
//   maps_out.json: kết quả của render.mjs (có thể bỏ qua nếu không có bản đồ: truyền "-")
// Chỉ dùng thư viện chuẩn của Node, không cần npm install.
import { readFileSync, writeFileSync } from "node:fs";

const [, , newsPath, mapsPath, outPath] = process.argv;
if (!newsPath || !outPath) {
  console.error("Dùng: node build_page.mjs news.json maps_out.json|- page.html");
  process.exit(1);
}
const news = JSON.parse(readFileSync(newsPath, "utf8"));
const mapsData = mapsPath && mapsPath !== "-" ? JSON.parse(readFileSync(mapsPath, "utf8")) : { css: "", maps: [] };
const mapById = new Map((mapsData.maps || []).map((m) => [m.id, m]));

const esc = (s) =>
  String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const para = (s) => esc(s);

const GROUPS = [
  { id: "nhom1", name: "IT, AI", want: 5 },
  { id: "nhom2", name: "Kinh tế - Tài chính", want: 5 },
  { id: "nhom3", name: "Xã hội", want: 5 },
  { id: "nhom4", name: "Khác", want: 10 },
];
const kind = news.kind === "tối" ? "Bản tin tối" : "Bản tin sáng";
const items = news.items || [];
const byGroup = [1, 2, 3, 4].map((g) => items.filter((it) => Number(it.group) === g));
const missingLines = GROUPS.map((g, i) => {
  const have = byGroup[i].length;
  return have < g.want ? `Nhóm ${g.name} chỉ có ${have}/${g.want} tin trong 12 giờ qua` : null;
}).filter(Boolean);

const PRI = {
  1: ["Ưu tiên 1", "Đọc ngay: ảnh hưởng trực tiếp đến tiền, thu nhập, việc làm, hoặc có hạn chót cần hành động."],
  2: ["Ưu tiên 2", "Nên đọc: tin về ngành, doanh nghiệp lớn, thị trường, chính sách hoặc công nghệ đổi cách làm việc; chính sách của Nhật về người nước ngoài, người Việt tại Nhật, sự kiện giao lưu Nhật - Việt."],
  3: ["Ưu tiên 3", "Đọc khi rảnh: tin sản phẩm, xã hội, quốc tế, không liên quan trực tiếp đến tiền hay việc làm."],
};

let n = 0;
const warnings = [];
function renderItem(it) {
  n += 1;
  const p = PRI[it.priority] ? it.priority : 3;
  const srcLine = (it.sources || []).map((s) => `${esc(s.name)} · ${esc(s.time)}`).join(" · ");
  let body = "";
  if (it.common) {
    body += `<p class="lbl">Thông tin chung</p><p>${para(it.common)}</p>`;
    if ((it.extra || []).length) {
      body += `<p class="lbl">Bổ sung theo từng báo</p>`;
      body += it.extra.map((e) => `<p><b>${esc(e.src)}:</b> ${para(e.text)}</p>`).join("");
    }
  } else {
    body += `<p>${para(it.summary)}</p>`;
  }
  const links = (it.sources || [])
    .map((s) => `<a class="lk" href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.name)} · ${esc(s.time)} ↗</a>`)
    .join("");
  const ids = Array.isArray(it.maps) ? it.maps : it.maps ? [it.maps] : [];
  const figs = [];
  for (const id of ids) {
    const m = mapById.get(id);
    if (m && m.figure) figs.push(m.figure);
    else warnings.push(`tin ${n}: bản đồ "${id}" ${m && m.error ? "lỗi: " + m.error : "không có trong maps_out.json"} (bỏ bản đồ)`);
  }
  const text = `<div class="tx"><div class="meta"><span class="tag p${p}">${PRI[p][0]}</span><span class="src">${srcLine}</span></div><h3><span class="no">${n}.</span> ${esc(it.title)}</h3>${body}<div class="lks">${links}</div></div>`;
  const mp = figs.length ? `<div class="mp">${figs.join("")}</div>` : "";
  return `<article class="${figs.length ? "has-map" : ""}">${text}${mp}</article>`;
}

const sections = GROUPS.map((g, i) => {
  const list = byGroup[i];
  const note = list.length < g.want ? `<p class="gnote">Chỉ có ${list.length}/${g.want} tin trong 12 giờ qua</p>` : "";
  return `<section id="${g.id}"><h2>${esc(g.name)} <small>${list.length} tin</small></h2>${note}${list.map(renderItem).join("")}</section>`;
}).join("");

const navBtns = GROUPS.map((g, i) => `<a class="nb" href="#${g.id}">${esc(g.name)} · ${byGroup[i].length}</a>`).join("");
const priBox = [1, 2, 3]
  .map((k) => `<div class="pr"><span class="tag p${k}">${PRI[k][0]}</span><span>${esc(PRI[k][1])}</span></div>`)
  .join("");
const missBox = missingLines.length ? `<div class="miss">${missingLines.map(esc).join("<br>")}</div>` : "";

const footer = (news.footer || []).map((l) => `<p>${esc(l)}</p>`).join("");
const check = news.checkLine ? `<p class="chk">${esc(news.checkLine)}</p>` : "";

const CSS = `
:root{--bg:#121417;--tx:#e8e6e1;--mut:#a3a39b;--card:#1c2024;--line:#2e343a;--ac:#e2a24a;--p1:#ff8f6b;--p1b:#3a1f17;--p2:#e2c36a;--p2b:#33290f;--p3:#9fb3c4;--p3b:#222b33;--lk:#8ec5ff}
*{box-sizing:border-box}
html{scroll-behavior:smooth;-webkit-text-size-adjust:100%}
body{margin:0;background:var(--bg);color:var(--tx);font:16px/1.55 "Be Vietnam Pro","Inter",system-ui,sans-serif}
.wrap{max-width:1100px;margin:0 auto;padding:16px}
header .k{color:var(--mut);font-size:.85em;margin:8px 0 0}
header h1{font-size:1.7em;line-height:1.25;margin:4px 0 8px}
header .d{color:var(--mut);margin:0 0 12px}
.nav{display:flex;flex-wrap:wrap;gap:8px;margin:12px 0}
.nb{display:inline-flex;align-items:center;min-height:40px;padding:0 14px;border:1px solid var(--line);border-radius:20px;background:var(--card);color:var(--tx);text-decoration:none}
.prbox{border:1px solid var(--line);border-radius:12px;background:var(--card);padding:12px 14px;margin:12px 0}
.prbox b{display:block;margin-bottom:6px}
.pr{display:flex;gap:10px;align-items:flex-start;margin:6px 0;font-size:.92em}
.pr .tag{flex:none}
.miss{margin:10px 0;padding:10px 14px;border:1px dashed var(--line);border-radius:10px;color:var(--p2);font-size:.92em}
section{margin-top:28px;scroll-margin-top:12px}
h2{font-size:1.35em;margin:0 0 12px;padding-bottom:6px;border-bottom:1px solid var(--line)}
h2 small{color:var(--mut);font-weight:400;font-size:.65em;margin-left:6px}
.gnote{color:var(--p2);font-size:.9em;margin:-4px 0 12px}
article{background:var(--card);border:1px solid var(--line);border-radius:12px;padding:16px;margin:0 0 16px}
article.has-map{display:grid;grid-template-columns:1fr;gap:14px}
.meta{display:flex;flex-wrap:wrap;gap:8px;align-items:center;color:var(--mut);font-size:.85em}
.tag{display:inline-block;padding:2px 10px;border-radius:12px;font-size:.82em;font-weight:600;white-space:nowrap}
.p1{background:var(--p1b);color:var(--p1);border:1px solid var(--p1);box-shadow:0 0 0 1px var(--p1) inset}
.p2{background:var(--p2b);color:var(--p2);border:1px solid #6b5a22}
.p3{background:var(--p3b);color:var(--p3);border:1px solid #3a4a58}
h3{font-size:1.1em;line-height:1.4;margin:8px 0 8px}
h3 .no{color:var(--ac)}
article p{margin:0 0 10px}
.lbl{color:var(--ac);font-weight:600;font-size:.88em;margin:12px 0 4px!important}
.lks{display:flex;flex-wrap:wrap;gap:8px;margin-top:8px}
.lk{display:inline-flex;align-items:center;min-height:40px;padding:0 12px;border:1px solid var(--line);border-radius:8px;color:var(--lk);text-decoration:none;font-size:.9em}
.mp{display:flex;flex-direction:column;gap:14px;max-width:560px;width:100%;margin:0 auto}
.mp figure{margin:0}
.mp svg{width:100%;height:auto;aspect-ratio:340/300;display:block;border-radius:8px}
.mp figcaption{font-size:.82em;color:var(--mut)}
footer{margin:32px 0 24px;color:var(--mut);font-size:.82em}
footer p{margin:0 0 6px}
.chk{border-top:1px dashed var(--line);padding-top:8px;margin-top:10px!important}
@media(min-width:900px){article.has-map{grid-template-columns:1fr 380px;align-items:start}.mp{max-width:none;margin:0}}
@media(max-width:699px){body{font-size:17px}}
`;

const html = `<!doctype html>
<html lang="vi" data-theme="dark">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="color-scheme" content="dark">
<title>${esc(kind)}</title>
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Be+Vietnam+Pro:wght@400;600;700&family=Inter:wght@400;600&display=swap" rel="stylesheet">
<style>${CSS}${mapsData.css || ""}</style>
</head>
<body>
<div class="wrap">
<header>
<p class="k">${esc(kind)}</p>
<h1>${esc(news.runAt)}</h1>
<p class="d">${esc(news.desc || "")}</p>
<nav class="nav">${navBtns}</nav>
<div class="prbox"><b>Ý nghĩa thẻ ưu tiên</b>${priBox}</div>
${missBox}
</header>
${sections}
<footer>${footer}${check}</footer>
</div>
</body>
</html>`;

writeFileSync(outPath, html);
const total = items.length;
console.log(JSON.stringify({ ok: true, items: total, perGroup: byGroup.map((a) => a.length), bytes: Buffer.byteLength(html), warnings }));
