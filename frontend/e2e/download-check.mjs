// Kiểm tra nút tải thật trên giao diện: dán link YouTube, bấm "Tải xuống"
// Chạy: npm run test:download [url] [baseUrl]
// ở định dạng đầu tiên của mục Video và kiểm tra file tải về có dung lượng thật.
// Mặc định dùng đúng video oyKcRkxAaLk (1080p) mà người dùng báo lỗi 403.
// Chạy: npm run test:download [url] [baseUrl]
import { chromium } from "playwright-core";
import { existsSync, statSync } from "node:fs";

const VIDEO_URL = process.argv[2] || "https://www.youtube.com/watch?v=oyKcRkxAaLk";
const BASE = process.argv[3] || process.env.UI_BASE || "http://127.0.0.1:5174";
const EDGE = [
  "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
  "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe",
].find((p) => existsSync(p));
if (!EDGE) {
  console.error("Không tìm thấy Microsoft Edge.");
  process.exit(2);
}

const browser = await chromium.launch({ executablePath: EDGE, headless: true });
const page = await browser.newPage();
page.setDefaultTimeout(120000);
let ok = false;
try {
  await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
  await page.fill("#videoUrl", VIDEO_URL);
  await page.getByRole("button", { name: /Tải Xuống/ }).click();
  const firstDownload = page.getByRole("link", { name: /Tải xuống/ }).first();
  await firstDownload.waitFor({ timeout: 180000 });
  console.log("Đã phân giải xong, bắt đầu bấm tải định dạng đầu tiên (backend sẽ tải/gộp rồi mới trả file)...");
  const [download] = await Promise.all([
    page.waitForEvent("download", { timeout: 1500000 }),
    firstDownload.click(),
  ]);
  const path = await download.path();
  const size = path ? statSync(path).size : 0;
  console.log(`File tải về: ${download.suggestedFilename()} — ${size} bytes`);
  ok = size > 10 * 1024 * 1024;
  console.log(ok ? "  PASS  tải qua giao diện thành công, file có dung lượng thật"
                 : "  FAIL  file tải về trống/quá nhỏ");
} catch (err) {
  console.log(`  FAIL  ${err?.message || err}`);
} finally {
  await browser.close();
}
process.exit(ok ? 0 : 1);
