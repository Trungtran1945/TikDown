// Kiểm thử toàn bộ luồng người dùng trên giao diện thật bằng Microsoft Edge (playwright-core).
// Yêu cầu: backend :8001 và frontend dev :5174 đang chạy.
// Chạy: npm run test:ui    (hoặc: node e2e/ui-full.mjs [baseUrl])
import { chromium } from "playwright-core";
import { existsSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const BASE = process.argv[2] || process.env.UI_BASE || "http://127.0.0.1:5174";
const HERE = dirname(fileURLToPath(import.meta.url));
const SHOTS = join(HERE, "..", "..", "replica", "screens");
mkdirSync(SHOTS, { recursive: true });

const EDGE_CANDIDATES = [
  "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
  "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe",
];
const edgePath = EDGE_CANDIDATES.find((p) => existsSync(p));
if (!edgePath) {
  console.error("Không tìm thấy Microsoft Edge để chạy kiểm thử UI.");
  process.exit(2);
}

let passed = 0;
let failed = 0;
function check(name, cond, extra = "") {
  if (cond) {
    passed += 1;
    console.log(`  PASS  ${name}`);
  } else {
    failed += 1;
    console.log(`  FAIL  ${name}  ${extra}`);
  }
}

const username = "ui" + String(Date.now()).slice(-8);
const password = "UiPass123!";
const newPassword = "UiPass456!";
const sampleVideo = "https://www.youtube.com/watch?v=aqz-KE-bpKQ";
const sampleStream =
  "https://devstreaming-cdn.apple.com/videos/streaming/examples/img_bipbop_adv_example_ts/master.m3u8";

const browser = await chromium.launch({ executablePath: edgePath, headless: true });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
const pageErrors = [];
page.on("pageerror", (err) => pageErrors.push(String(err)));
page.setDefaultTimeout(60000);

async function logout() {
  await page.goto(`${BASE}/channels`, { waitUntil: "domcontentloaded" }).catch(() => {});
  const menuBtn = page.locator("nav button")
    .filter({ hasText: new RegExp(`Nguoi Dung UI|${username}`) }).first();
  if (await menuBtn.isVisible().catch(() => false)) {
    await menuBtn.click();
    await page.getByRole("button", { name: /Đăng xuất/ }).click();
    await page.waitForURL(`${BASE}/`, { timeout: 30000 }).catch(() => {});
  }
}

try {
  // 1) Trang chu + tai nhanh bang link (khach chua dang nhap)
  await page.goto(`${BASE}/`, { waitUntil: "domcontentloaded" });
  await page.fill("#videoUrl", sampleVideo);
  await page.getByRole("button", { name: /Tải Xuống/ }).click();
  await page.getByText(/Big Buck Bunny/).first().waitFor({ timeout: 180000 });
  check("trang chu phan giai duoc video that", true);
  check("co nut tai video/audio", (await page.getByRole("link", { name: /Tải xuống/ }).count()) > 1);
  await page.screenshot({ path: join(SHOTS, "clone-home.png") });

  // 2) Dang ky tai khoan moi -> vao Quan ly kenh, thay nhan khong gioi han
  await page.goto(`${BASE}/register`, { waitUntil: "domcontentloaded" });
  await page.fill("#reg-username", username);
  await page.fill("#reg-fullname", "Nguoi Dung UI");
  await page.fill("#reg-email", `${username}@example.com`);
  await page.fill("#reg-password", password);
  await page.fill("#reg-confirm", password);
  await page.locator("label").filter({ hasText: "Tôi đã đọc và đồng ý" }).locator("input[type=checkbox]").check();
  await page.getByRole("button", { name: /^Đăng ký$/ }).click();
  await page.waitForURL("**/channels");
  check("dang ky UI xong vao duoc Quan ly kenh", true);
  await page.getByText(/không giới hạn/).first().waitFor({ timeout: 30000 }).catch(() => {});
  check("hien nhan khong gioi han (local)",
    await page.getByText(/không giới hạn/).first().isVisible().catch(() => false));

  // 3) Them kenh -> tu dong dong bo -> chi tiet kenh co video
  await page.fill("#ch-url", "https://www.youtube.com/@YouTube");
  await page.getByRole("button", { name: /Thêm kênh/ }).click();
  await page.getByText(/và đồng bộ ngay:/).waitFor({ timeout: 300000 });
  check("them kenh + tu dong dong bo ngay tren UI", true);
  await page.getByRole("link", { name: /Chi tiết & thư viện/ }).first().click();
  await page.waitForURL(/\/channels\/\d+/);
  await page.getByText(/Video \(\d+\)/).waitFor({ timeout: 60000 });
  const videoCount = await page.getByRole("button", { name: /Tải về máy/ }).count();
  check("chi tiet kenh co video da dong bo + nut tai", videoCount > 0, `count=${videoCount}`);
  await page.screenshot({ path: join(SHOTS, "clone-channel.png") });

  // 4) Thu vien video: tim kiem theo tieu de that cua the dau tien
  const firstTitle = (await page.locator("article h3").first().innerText().catch(() => "")).trim();
  await page.goto(`${BASE}/videos`, { waitUntil: "domcontentloaded" });
  await page.getByRole("heading", { name: "Thư viện video" }).waitFor();
  if (firstTitle) {
    await page.fill("#video-search", firstTitle.slice(0, 14));
    await page.getByRole("button", { name: /Tìm kiếm/ }).click();
    await page.waitForTimeout(2500);
    check("tim kiem video theo tieu de co ket qua",
      (await page.locator("article").count()) > 0);
  }

  // 5) Ghi livestream that tren UI: bat dau ghi -> dung ghi -> co file de tai
  await page.goto(`${BASE}/lives`, { waitUntil: "domcontentloaded" });
  await page.fill("#rec-title", "Live UI test");
  await page.fill("#rec-url", sampleStream);
  await page.getByRole("button", { name: /Bắt đầu ghi live/ }).click();
  await page.getByRole("button", { name: /Dừng ghi/ }).first().waitFor({ timeout: 60000 });
  check("bat dau ghi live tren UI", true);
  await page.waitForTimeout(10000);
  await page.getByRole("button", { name: /Dừng ghi/ }).first().click();
  await page.getByRole("link", { name: /Tải file đã ghi/ }).first().waitFor({ timeout: 90000 });
  check("dung ghi xong co file de tai", true);

  // 6) Nang cap: banner mo khoa + tao don + xac nhan kich hoat
  await page.goto(`${BASE}/upgrade`, { waitUntil: "domcontentloaded" });
  await page.getByText(/đã mở khóa toàn bộ/).waitFor({ timeout: 30000 }).catch(() => {});
  check("trang nang cap hien banner mo khoa local",
    await page.getByText(/đã mở khóa toàn bộ/).isVisible().catch(() => false));
  await page.locator("article").filter({ hasText: "Khởi đầu" })
    .getByRole("button", { name: /Nâng cấp ngay/ }).click();
  await page.getByText("Thanh toán bằng chuyển khoản").waitFor({ timeout: 30000 });
  await page.getByRole("button", { name: /Tôi đã chuyển khoản/ }).click();
  await page.getByText(/Đã kích hoạt|Gói đã được kích hoạt/).first().waitFor({ timeout: 60000 }).catch(() => {});
  await page.getByText("Đơn hàng của tôi").waitFor({ timeout: 30000 });
  check("don hang xuat hien trong danh sach don cua toi",
    await page.getByText("Đơn hàng của tôi").isVisible());

  // 7) Ho tro: gui tin nhan tu trang ho tro
  await page.goto(`${BASE}/support`, { waitUntil: "domcontentloaded" });
  await page.fill("#support-input", "Xin chào admin, tôi cần hỗ trợ UI test");
  await page.getByRole("button", { name: /Gửi tin nhắn/ }).click();
  await page.getByText("Xin chào admin, tôi cần hỗ trợ UI test").waitFor({ timeout: 30000 });
  check("gui tin ho tro tren UI", true);

  // 8) Ho so: hien khong gioi han + luu thong tin
  await page.goto(`${BASE}/profile`, { waitUntil: "domcontentloaded" });
  await page.getByText(/Không giới hạn/).first().waitFor({ timeout: 30000 }).catch(() => {});
  check("ho so hien khong gioi han",
    await page.getByText(/Không giới hạn/).first().isVisible().catch(() => false));
  await page.fill("#pf-fullname", "Nguoi Dung UI");
  await page.getByRole("button", { name: /Lưu thông tin/ }).click();
  await page.getByText(/Đã lưu thông tin/).waitFor({ timeout: 30000 });
  check("luu ho so tren UI", true);

  // 9) Dang xuat + dat lai mat khau ngay tren UI local + dang nhap bang mat khau moi
  await logout();
  await page.goto(`${BASE}/login`, { waitUntil: "domcontentloaded" });
  await page.getByRole("button", { name: /Quên mật khẩu/ }).click();
  await page.getByPlaceholder("Tên đăng nhập hoặc email").fill(username);
  await page.getByRole("button", { name: /Cấp mã xác nhận/ }).click();
  await page.getByText(/mã của bạn:/).waitFor({ timeout: 60000 });
  const bodyText = await page.locator("body").innerText();
  const code = (bodyText.match(/mã của bạn:\s*(\d{6})/) || [])[1] || "";
  check("quen mat khau cap duoc ma 6 so tren UI", /^\d{6}$/.test(code), code);
  await page.getByPlaceholder("Mã xác nhận 6 số").fill(code);
  await page.getByPlaceholder(/Mật khẩu mới/).fill(newPassword);
  await page.getByRole("button", { name: /^Đặt lại mật khẩu$/ }).click();
  await page.getByText(/Đã đặt lại mật khẩu/).waitFor({ timeout: 60000 });
  check("dat lai mat khau tren UI", true);
  await page.fill("#login-username", username);
  await page.fill("#login-password", newPassword);
  await page.getByRole("button", { name: /^Đăng nhập$/ }).click();
  await page.waitForURL("**/channels");
  check("dang nhap bang mat khau moi tren UI", true);

  // 10) Admin: xem don hang + tra loi ho tro cua user o muc 7
  await logout();
  await page.goto(`${BASE}/login`, { waitUntil: "domcontentloaded" });
  await page.fill("#login-username", "admin");
  await page.fill("#login-password", "Admin@123");
  await page.getByRole("button", { name: /^Đăng nhập$/ }).click();
  await page.waitForURL("**/channels");
  await page.goto(`${BASE}/admin`, { waitUntil: "domcontentloaded" });
  await page.getByText("Trang quản trị").waitFor();
  await page.getByRole("tab", { name: /Đơn hàng/ }).click();
  await page.locator(`td:text-is("${username}")`).waitFor({ timeout: 30000 }).catch(() => {});
  check("admin thay don hang cua user UI",
    (await page.locator(`td:text-is("${username}")`).count()) > 0);
  await page.getByRole("tab", { name: /Hỗ trợ/ }).click();
  await page.getByText(`@${username}`).first().click({ timeout: 30000 });
  await page.getByText("Xin chào admin, tôi cần hỗ trợ UI test").waitFor({ timeout: 60000 });
  check("admin thay tin ho tro cua user", true);
  await page.fill("#support-input", "Admin đã nhận, cảm ơn bạn!");
  await page.getByRole("button", { name: /Gửi tin nhắn/ }).click();
  await page.locator("div.bg-emerald-500", { hasText: "Admin đã nhận, cảm ơn bạn!" })
    .waitFor({ timeout: 30000 });
  check("admin tra loi ho tro tren UI", true);
  await page.screenshot({ path: join(SHOTS, "clone-admin.png") });
} catch (err) {
  failed += 1;
  console.log(`  FAIL  loi giua chung: ${err?.message || err}`);
  await page.screenshot({ path: join(SHOTS, "clone-ui-fail.png") }).catch(() => {});
} finally {
  check("khong co loi JS (pageerror)", pageErrors.length === 0, pageErrors.join(" | ").slice(0, 300));
  await browser.close();
}

console.log(`\nKet qua UI: ${passed} PASS, ${failed} FAIL (user=${username})`);
process.exit(failed ? 1 : 0);
