// Tang phien ban theo quy tac trong CHANGELOG.md
//   npm run version:small   cap nhat nho: 1.0 -> 1.1
//   npm run version:big     cap nhat lon: 1.5 -> 2.0
// Sua file VERSION va them muc moi o dau CHANGELOG.md de ghi thay doi.
import fs from "node:fs";
import path from "node:path";
import { PROJECT_ROOT } from "../lib/paths.ts";

export const VERSION_PATTERN = /^(\d+)\.(\d+)$/;

export function bump(version: string, kind: "small" | "big"): string {
  const m = VERSION_PATTERN.exec(version.trim());
  if (!m) throw new Error(`VERSION phải dạng LỚN.NHỎ (vd 1.1), đang là "${version.trim()}"`);
  const [major, minor] = [Number(m[1]), Number(m[2])];
  return kind === "big" ? `${major + 1}.0` : `${major}.${minor + 1}`;
}

// Them muc phien ban moi LEN DAU danh sach (ngay sau dong "---"), giu kieu xuong dong cua file (LF / CRLF).
// Loi cu: file tren Windows la CRLF nen khong thay moc "---\n\n" -> muc moi bi noi xuong cuoi file.
// Khong co "---": chen truoc muc "## x.y" dau tien (hoac cuoi file neu chua co muc nao).
export function addChangelogEntry(changelog: string, version: string, date: string, kind: "small" | "big"): string {
  const eol = changelog.includes("\r\n") ? "\r\n" : "\n";
  const text = changelog.replace(/\r\n/g, "\n");
  const entry = `## ${version} · ${date}\n\n- (ghi thay đổi${kind === "big" ? " lớn" : ""} ở đây)\n\n`;
  const marker = /^---[ \t]*\n\n?/m.exec(text);
  const firstEntry = /^## \d+\.\d+/m.exec(text);
  const at = marker ? marker.index + marker[0].length : firstEntry ? firstEntry.index : -1;
  const out = at >= 0 ? text.slice(0, at) + entry + text.slice(at) : `${text.replace(/\n*$/, "\n\n")}${entry.trimEnd()}\n`;
  return out.replace(/\n/g, eol);
}

const kind = process.argv[2];
if (kind === "small" || kind === "big") {
  const versionFile = path.join(PROJECT_ROOT, "VERSION");
  const changelogFile = path.join(PROJECT_ROOT, "CHANGELOG.md");
  const current = fs.readFileSync(versionFile, "utf8");
  const next = bump(current, kind);
  fs.writeFileSync(versionFile, `${next}\n`);

  const today = new Date().toISOString().slice(0, 10);
  fs.writeFileSync(changelogFile, addChangelogEntry(fs.readFileSync(changelogFile, "utf8"), next, today, kind));
  console.log(`✔ ${current.trim()} → ${next} (cập nhật ${kind === "big" ? "lớn" : "nhỏ"}). Ghi thay đổi vào CHANGELOG.md mục ## ${next}.`);
} else if (kind !== undefined) {
  console.error("Dùng: npm run version:small | npm run version:big");
  process.exitCode = 1;
}
