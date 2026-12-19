// Thu cookie Douyin bang Edge that (qua cua anti-bot __ac) de backend tu kiem tra live Douyin.
// Chay: node e2e/harvest-douyin-cookies.mjs [urlProfileDouyin]
// Ket qua: ../../backend/storage/douyin-cookies.json (da duoc .gitignore bo qua).
import { chromium } from "playwright-core";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const OUT = join(HERE, "..", "..", "backend", "storage", "douyin-cookies.json");
const EDGE = [
  "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
  "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe",
].find((p) => existsSync(p));
if (!EDGE) {
  console.error("Khong tim thay Microsoft Edge de thu cookie Douyin.");
  process.exit(1);
}

const target = process.argv[2] || "https://www.douyin.com/";
const browser = await chromium.launch({ executablePath: EDGE, headless: true });
const ctx = await browser.newContext({
  userAgent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 "
    + "(KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36",
});
const page = await ctx.newPage();
await page.goto(target, { waitUntil: "domcontentloaded", timeout: 60000 });
await page.waitForTimeout(9000);
let cookies = (await ctx.cookies()).filter((c) => c.domain.includes("douyin"));
if (!cookies.some((c) => c.name === "__ac_signature")) {
  await page.waitForTimeout(8000);
  cookies = (await ctx.cookies()).filter((c) => c.domain.includes("douyin"));
}
await browser.close();

if (!cookies.some((c) => c.name === "ttwid")) {
  console.error("Thu cookie that bai: chua nhan duoc cookie ttwid cua Douyin. Thu lai sau hoac mo trang bang tay de qua cua xac minh.");
  process.exit(2);
}
mkdirSync(dirname(OUT), { recursive: true });
writeFileSync(OUT, JSON.stringify(cookies));
console.log(`Da luu ${cookies.length} cookie Douyin vao ${OUT}`);
