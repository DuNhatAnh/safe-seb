import assert from "node:assert/strict";
import test from "node:test";
import { stampHtml } from "../scripts/stamp-assets.ts";

test("stampHtml gắn/ghi đè ?v= cho js, css, img; bỏ qua vendor và file không có", () => {
  const html = `<link href="css/style.css"><script src="js/app.js?v=old"></script><img src="img/logo.png?v=3">` +
    `<script src="vendor/katex/katex.min.js"></script><script src="js/missing.js"></script><a href="exam.html">`;
  const out = stampHtml(html, (p) => (p === "js/missing.js" ? null : "h-" + p.length));
  assert.equal(out,
    `<link href="css/style.css?v=h-13"><script src="js/app.js?v=h-9"></script><img src="img/logo.png?v=h-12">` +
    `<script src="vendor/katex/katex.min.js"></script><script src="js/missing.js"></script><a href="exam.html">`);
});
