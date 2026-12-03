import { chromium } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";

const BASE_URL = process.env.BASE_URL || "https://smso.site";
const AUTH_DIR = path.resolve("scripts/video-recorder/.auth");
const AUTH_FILE = path.join(AUTH_DIR, "storage-state.json");

async function main() {
  fs.mkdirSync(AUTH_DIR, { recursive: true });

  console.log("🚀 กำลังเปิดเบราว์เซอร์ 16:9 เพื่อล็อกอิน (ยังไม่เริ่มอัดวิดีโอ)...");
  console.log(`🌐 URL: ${BASE_URL}/dashboard`);

  const browser = await chromium.launch({
    headless: false,
    args: ["--window-size=1320,800", "--window-position=80,40"],
  });

  const context = await browser.newContext({
    viewport: { width: 1280, height: 720 },
    locale: "th-TH",
  });

  const page = await context.newPage();
  await page.bringToFront();
  await page.goto(`${BASE_URL}/dashboard`, { waitUntil: "domcontentloaded", timeout: 30000 });
  await page.bringToFront();

  console.log("\n========================================================");
  console.log("🔐 กรุณากรอก Username และ Password ในหน้าต่างเบราว์เซอร์ที่เปิดขึ้นมา");
  console.log("   เมื่อล็อกอินสำเร็จและเข้าสู่หน้าแรก (Dashboard) ระบบจะบันทึก Session อัตโนมัติ");
  console.log("========================================================\n");

  // รอจนกว่าผู้ใช้จะล็อกอินสำเร็จและเมนูด้านซ้ายปรากฏขึ้น (สูงสุด 5 นาที)
  await page.locator('aside:visible button:has-text("เครื่องมือ & Tools")').first().waitFor({
    state: "visible",
    timeout: 300000,
  });

  // รอให้ localStorage / cookies บันทึกเสร็จสมบูรณ์
  await new Promise((r) => setTimeout(r, 1500));

  await context.storageState({ path: AUTH_FILE });
  await browser.close();

  console.log(`\n💾 บันทึก Session เรียบร้อยแล้วที่: ${AUTH_FILE}`);
  console.log("🎬 พร้อมเริ่มอัดหน้าจอ 16:9 Full HD อัตโนมัติแล้ว!\n");
}

main().catch((err) => {
  console.error("❌ เกิดข้อผิดพลาดในการล็อกอิน:", err);
  process.exit(1);
});
