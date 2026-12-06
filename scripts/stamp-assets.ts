// Gan ?v=<hash noi dung> vao moi duong dan js/css/img trong public/*.html.
// Nho vay vercel.json cho trinh duyet giu cac file nay 1 nam: file doi -> hash doi -> tai ban moi.
// Chi chay khi build tren Vercel (hoac --force) de khong lam ban file HTML trong may.
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const PUBLIC_DIR = path.resolve(import.meta.dirname, "..", "public");
const ASSET_REF = /(src|href)="((?:js|css|img)\/[^"?#]+)(?:\?v=[^"]*)?"/g;

export function stampHtml(html: string, hashOf: (assetPath: string) => string | null): string {
  return html.replace(ASSET_REF, (whole, attr: string, assetPath: string) => {
    const hash = hashOf(assetPath);
    return hash ? `${attr}="${assetPath}?v=${hash}"` : whole;
  });
}

function hashFile(assetPath: string): string | null {
  const file = path.join(PUBLIC_DIR, assetPath);
  if (!fs.existsSync(file)) return null;
  return crypto.createHash("sha1").update(fs.readFileSync(file)).digest("hex").slice(0, 8);
}

if (path.resolve(process.argv[1] ?? "") === fileURLToPath(import.meta.url)) {
  if (!process.env.VERCEL && !process.argv.includes("--force")) {
    console.log("stamp-assets: bỏ qua (chỉ chạy khi build trên Vercel).");
  } else {
    for (const name of fs.readdirSync(PUBLIC_DIR).filter((f) => f.endsWith(".html"))) {
      const file = path.join(PUBLIC_DIR, name);
      fs.writeFileSync(file, stampHtml(fs.readFileSync(file, "utf8"), hashFile));
    }
    console.log("stamp-assets: đã gắn mã phiên bản cho js/css/img.");
  }
}
