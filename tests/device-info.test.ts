// Doc doi may / he dieu hanh / trinh duyet tu User-Agent (public/js/app.js: parseDeviceInfo, deviceLabel)
// + tom tat thiet bi tu nhat ky (public/js/log-summary.js: deviceSummary)
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";

const context = vm.createContext({ console });
for (const file of ["app.js", "log-summary.js"]) {
  vm.runInContext(fs.readFileSync(path.join(import.meta.dirname, "..", "public", "js", file), "utf8"), context, { filename: file });
}
const { parseDeviceInfo, deviceLabel, deviceSummary } = vm.runInContext("({ parseDeviceInfo, deviceLabel, deviceSummary })", context);
const plain = (v: unknown) => JSON.parse(JSON.stringify(v));

test("app Android (WebView): đời máy Samsung + Android + đánh dấu WebView", () => {
  const info = parseDeviceInfo("Mozilla/5.0 (Linux; Android 13; SM-A536E Build/TP1A.220624.014; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0.6778.135 Mobile Safari/537.36");
  assert.deepEqual(plain(info), { os: "Android 13", model: "SM-A536E", brand: "Samsung", browser: "Chrome 131", webview: true });
  assert.equal(deviceLabel(info), "Samsung SM-A536E · Android 13");
});

test("Chrome Android rút gọn User-Agent (đời máy \"K\") → không đoán bừa đời máy", () => {
  const info = parseDeviceInfo("Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36");
  assert.equal(info.model, "");
  assert.equal(info.os, "Android 10");
  assert.equal(info.webview, false);
  assert.equal(deviceLabel(info), "Không rõ đời máy · Android 10");
});

test("các hãng hay gặp: OPPO, Xiaomi, vivo, realme; iPhone; máy tính Windows + Edge / Cốc Cốc", () => {
  assert.equal(parseDeviceInfo("Mozilla/5.0 (Linux; Android 12; CPH2387) Chrome/120").brand, "OPPO");
  assert.equal(parseDeviceInfo("Mozilla/5.0 (Linux; Android 13; Redmi Note 12) Chrome/120").brand, "Xiaomi");
  assert.equal(parseDeviceInfo("Mozilla/5.0 (Linux; Android 11; V2027) Chrome/120").brand, "vivo");
  assert.equal(parseDeviceInfo("Mozilla/5.0 (Linux; Android 14; RMX3830) Chrome/120").brand, "realme");
  const iphone = parseDeviceInfo("Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1");
  assert.equal(deviceLabel(iphone), "Apple iPhone · iOS 17.4");
  assert.equal(iphone.browser, "Safari 17");
  const edge = parseDeviceInfo("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0");
  assert.equal(edge.os, "Windows 10/11");
  assert.equal(edge.browser, "Edge 131");
  assert.equal(parseDeviceInfo("Mozilla/5.0 (Windows NT 10.0) Chrome/128 Safari/537.36 coc_coc_browser/128.0").browser, "Cốc Cốc 128");
  assert.equal(deviceLabel(parseDeviceInfo("")), "Không rõ đời máy");
});

test("deviceSummary: lấy bản app / web + đời máy từ nhật ký; bài cũ chỉ có MOI_TRUONG", () => {
  const app = deviceSummary([
    { type: "MOI_TRUONG", detail: "Môi trường thi: Ứng dụng Android (Kiosk)" },
    { type: "THIET_BI", detail: "Samsung SM-A536E · Android 13 · Bản app Android v1.13" }
  ]);
  assert.deepEqual(plain(app), { env: "app", envLabel: "Bản app Android", device: "Samsung SM-A536E · Android 13 · Bản app Android v1.13" });
  assert.equal(deviceSummary([{ type: "MOI_TRUONG", detail: "Môi trường thi: Trình duyệt web" }]).env, "web");
  assert.equal(deviceSummary([{ type: "MOI_TRUONG", detail: "Môi trường thi: Safe Exam Browser" }]).env, "seb");
  assert.deepEqual(plain(deviceSummary(null)), { env: null, envLabel: "Không rõ", device: "" });
});
