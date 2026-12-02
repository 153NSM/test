"use strict";
// 관람객 읽기자료(wsc/reading/index.html)를 A4 PDF(wsc/reading/wsc-reading.pdf)로 만든다.
//
// 사용법:
//   WSC_FONT_DIRS=<noto-sans-kr 폴더>:<noto-serif-kr 폴더> node wsc/tools/make_reading.js
//   (폴더는 npm의 @fontsource/noto-sans-kr, @fontsource/noto-serif-kr 패키지를 받아 푼 곳)
// 글꼴 폴더를 주지 않으면 컴퓨터에 설치된 한글 글꼴로 만든다.
// 페이지마다 내용이 A4 한 장을 넘치면 멈추고 알려 준다.
const path = require("node:path");
const fs = require("node:fs");
const { pathToFileURL } = require("node:url");
const { chromium } = require("playwright");

const HTML = path.join(__dirname, "..", "reading", "index.html");
const OUT = path.join(__dirname, "..", "reading", "wsc-reading.pdf");
const WEIGHTS = { "noto-sans-kr": [400, 500, 700, 800, 900], "noto-serif-kr": [400, 700, 900] };

function fontLinks() {
  const dirs = (process.env.WSC_FONT_DIRS || "").split(":").filter(Boolean);
  const links = [];
  for (const dir of dirs) {
    const pkg = JSON.parse(fs.readFileSync(path.join(dir, "package.json"), "utf8"));
    const name = pkg.name.split("/").pop();
    for (const w of WEIGHTS[name] || []) {
      const css = path.join(dir, w + ".css");
      if (fs.existsSync(css)) links.push(pathToFileURL(css).href);
    }
  }
  return links;
}

(async () => {
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    await page.goto(pathToFileURL(HTML).href);
    for (const href of fontLinks()) await page.addStyleTag({ url: href });
    await page.evaluate(() => document.fonts.ready);
    await page.waitForLoadState("networkidle");

    const problems = await page.$$eval(".page", (pages) => pages.flatMap((p) => {
      const out = [];
      const body = p.querySelector(".body");
      const foot = p.querySelector(".foot");
      const last = body.lastElementChild.getBoundingClientRect();
      if (last.bottom > foot.getBoundingClientRect().top - 2) out.push(p.id + ": 내용이 아래 QR 칸과 겹침");
      if (foot.getBoundingClientRect().bottom > p.getBoundingClientRect().bottom + 1) out.push(p.id + ": A4 밖으로 넘침");
      p.querySelectorAll("img").forEach((img) => { if (!img.naturalWidth) out.push(p.id + ": 그림을 못 읽음 " + img.getAttribute("src")); });
      return out;
    }));
    const fonts = await page.evaluate(() => [...document.fonts].filter((f) => f.status === "loaded").map((f) => f.family));
    if (problems.length) { console.error(problems.join("\n")); process.exitCode = 1; return; }

    await page.emulateMedia({ media: "print" });
    await page.pdf({ path: OUT, format: "A4", printBackground: true, preferCSSPageSize: true });
    console.log("saved", path.relative(process.cwd(), OUT), "| fonts:", [...new Set(fonts)].join(", ") || "(시스템 글꼴)");
  } finally {
    await browser.close();
  }
})();
