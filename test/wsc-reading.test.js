"use strict";
// 관람객 읽기자료(wsc/reading/index.html)가 미션 화면과 어긋나지 않는지 검사한다.
const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { loadWscCore } = require("./wsc-load");

const W = loadWscCore();
const DIR = path.join(__dirname, "..", "wsc", "reading");
const html = fs.readFileSync(path.join(DIR, "index.html"), "utf8");
const qrImgs = (part) => [...part.matchAll(/<img\b[^>]*\bsrc="([^"]*qr\/[^"]+)"/g)].map((m) => m[1]);
const sections = Object.fromEntries([...html.matchAll(/<section class="page" id="([a-z]+)">([\s\S]*?)<\/section>/g)].map((m) => [m[1], m[2]]));

test("읽기자료: 본부 1장 + 과학자 5장이 미션 순서대로 있다", () => {
  assert.deepEqual(Object.keys(sections), ["start", ...W.LABS.map((l) => l.id)]);
});

test("읽기자료: 과학자마다 미션 제목·오늘의 문제가 미션 화면과 같고, 자기 연구실 QR을 쓴다", () => {
  for (const lab of W.LABS) {
    const s = sections[lab.id];
    assert.ok(s.includes(lab.title), lab.id + " 미션 제목");
    assert.ok(s.includes(`<p class="q">${lab.question}</p>`), lab.id + " 오늘의 문제");
    assert.deepEqual(qrImgs(s), [`../print/qr/${lab.id}.png`], lab.id + " QR");
  }
  assert.deepEqual(qrImgs(sections.start), ["../print/qr/start.png"]);
});

test("읽기자료·QR 카드: 쓰는 그림 파일이 모두 있다", () => {
  const cards = fs.readFileSync(path.join(DIR, "..", "print", "cards.html"), "utf8");
  const refs = [
    ...[...html.matchAll(/<img\b[^>]*\bsrc="([^"]+)"/g)].map((m) => path.join(DIR, m[1])),
    ...[...cards.matchAll(/<img\b[^>]*\bsrc="([^"]+)"/g)].map((m) => path.join(DIR, "..", "print", m[1])),
  ];
  assert.ok(refs.length >= 12);
  for (const f of refs) assert.ok(fs.existsSync(f), f);
});

test("QR 카드: 카드 6장이 각자 맞는 QR과 주소를 쓴다", () => {
  const cards = fs.readFileSync(path.join(DIR, "..", "print", "cards.html"), "utf8");
  const ids = { "00-start": "start", "01-jang-G": "jang", "02-kepler-R": "kepler", "03-newton-E": "newton", "04-curie-A": "curie", "05-johnson-T": "johnson" };
  const found = [...cards.matchAll(/<section class="card" id="([^"]+)">([\s\S]*?)<\/section>/g)];
  assert.deepEqual(found.map((m) => m[1]), Object.keys(ids));
  for (const [, id, body] of found) {
    const lab = ids[id];
    assert.deepEqual(qrImgs(body), [`qr/${lab}.png`], id);
    const url = "https://153nsm.github.io/test/wsc/" + (lab === "start" ? "" : "?lab=" + lab);
    assert.ok(body.includes(`<p class="url">${url}</p>`), id + " 주소");
  }
});

test("읽기자료: 보기와 정답 번호는 싣지 않는다 (QR을 찍어야 문제가 나옴)", () => {
  for (const lab of W.LABS) {
    for (const choice of lab.choices) assert.ok(!sections[lab.id].includes(choice), `${lab.id} 보기 "${choice}"`);
  }
  assert.doesNotMatch(html, /[①②③④]/);
});

test("읽기자료: QR 그림 파일과 인쇄용 PDF가 있다", () => {
  for (const id of ["start", ...W.LABS.map((l) => l.id)]) {
    assert.ok(fs.existsSync(path.join(DIR, "..", "print", "qr", id + ".png")), id + ".png");
  }
  const pdf = fs.readFileSync(path.join(DIR, "wsc-reading.pdf"));
  assert.equal(pdf.subarray(0, 5).toString(), "%PDF-");
});
