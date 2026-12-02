"use strict";
// 인쇄물을 만든다.
//   - 관람객 읽기자료: wsc/reading/index.html → wsc/reading/wsc-reading.pdf (A4 6쪽)
//   - QR 카드:         wsc/print/cards.html   → wsc/print/wsc-qr-cards.pdf (A6 6쪽) + 카드별 PNG(300dpi)
//
// 사용법:
//   python3 wsc/tools/make_qr.py      # QR 그림(wsc/print/qr/*.png)이 없거나 주소를 바꿨을 때
//   WSC_FONT_DIRS=<noto-sans-kr 폴더>:<noto-serif-kr 폴더> node wsc/tools/make_reading.js
//   (폴더는 npm의 @fontsource/noto-sans-kr, @fontsource/noto-serif-kr 패키지를 받아 푼 곳의 package 폴더)
// 글꼴 폴더를 주지 않으면 컴퓨터에 설치된 한글 글꼴로 만든다.
// 내용이 종이 밖으로 넘치거나 그림을 못 읽으면 멈추고 알려 준다.
const path = require("node:path");
const fs = require("node:fs");
const { pathToFileURL } = require("node:url");
const { chromium } = require("playwright");

const WSC = path.join(__dirname, "..");
const WEIGHTS = { "noto-sans-kr": [400, 500, 700, 800, 900], "noto-serif-kr": [400, 700, 900] };

function fontLinks() {
  const dirs = (process.env.WSC_FONT_DIRS || "").split(":").filter(Boolean);
  const links = [];
  for (const dir of dirs) {
    const pkg = JSON.parse(fs.readFileSync(path.join(dir, "package.json"), "utf8"));
    for (const w of WEIGHTS[pkg.name.split("/").pop()] || []) {
      const css = path.join(dir, w + ".css");
      if (fs.existsSync(css)) links.push(pathToFileURL(css).href);
    }
  }
  return links;
}

async function open(browser, file, scale) {
  const page = await browser.newPage({ deviceScaleFactor: scale || 1 });
  await page.goto(pathToFileURL(file).href);
  for (const href of fontLinks()) await page.addStyleTag({ url: href });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForLoadState("networkidle");
  await page.emulateMedia({ media: "print" });
  return page;
}

// 각 종이(.page / .card) 안에서 요소가 종이 밖으로 나가거나, 본문이 QR 칸과 겹치거나, 그림이 비었는지 본다
async function check(page, selector, footSelector) {
  return page.$$eval(selector, (sheets, foot) => sheets.flatMap((p) => {
    const out = [];
    const box = p.getBoundingClientRect();
    p.querySelectorAll("*").forEach((el) => {
      const r = el.getBoundingClientRect();
      if (r.height && r.bottom > box.bottom + 1) out.push(p.id + ": 종이 밖으로 넘침 (" + el.tagName.toLowerCase() + "." + el.className + ")");
    });
    if (foot) {
      const body = p.querySelector(".body");
      const f = p.querySelector(foot);
      if (body && f && body.lastElementChild.getBoundingClientRect().bottom > f.getBoundingClientRect().top - 2) out.push(p.id + ": 내용이 아래 QR 칸과 겹침");
    }
    p.querySelectorAll("img").forEach((img) => { if (!img.naturalWidth) out.push(p.id + ": 그림을 못 읽음 " + img.getAttribute("src")); });
    return [...new Set(out)];
  }), footSelector || null);
}

(async () => {
  const browser = await chromium.launch();
  try {
    // 1) 관람객 읽기자료 (A4)
    const reading = await open(browser, path.join(WSC, "reading", "index.html"));
    // 2) QR 카드 (A6). PNG는 300dpi = 96dpi 화면의 3.125배
    const cards = await open(browser, path.join(WSC, "print", "cards.html"), 300 / 96);
    const problems = [...await check(reading, ".page", ".foot"), ...await check(cards, ".card")];
    if (problems.length) { console.error(problems.join("\n")); process.exitCode = 1; return; }

    await reading.pdf({ path: path.join(WSC, "reading", "wsc-reading.pdf"), printBackground: true, preferCSSPageSize: true });
    await cards.pdf({ path: path.join(WSC, "print", "wsc-qr-cards.pdf"), printBackground: true, preferCSSPageSize: true });
    for (const el of await cards.$$(".card")) {
      await el.screenshot({ path: path.join(WSC, "print", (await el.getAttribute("id")) + ".png") });
    }
    const fonts = await reading.evaluate(() => [...new Set([...document.fonts].filter((f) => f.status === "loaded").map((f) => f.family))]);
    console.log("saved wsc/reading/wsc-reading.pdf, wsc/print/wsc-qr-cards.pdf, wsc/print/*.png | fonts:", fonts.join(", ") || "(시스템 글꼴)");
  } finally {
    await browser.close();
  }
})();
