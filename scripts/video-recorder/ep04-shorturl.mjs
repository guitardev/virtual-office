import fs from "node:fs";
import {
  BASE_URL,
  loadTimings,
  startDesktopRecorder,
  runTimedScene,
  showFullCard,
  hideFullCard,
  showCallout,
  hideCallout,
  spotlightElement,
  clearSpotlight,
  pause,
  smoothScrollTo,
  tapWithHighlight,
  typeSlowly,
  navigateFromSidebar,
} from "./recorder-utils.mjs";

/**
 * Episode: ระบบย่อลิงก์ราชการอัจฉริยะ (Short URL) — 16:9 HD + Motion Effects + Bella eleven_v3
 * หมายเหตุ: สาธิตแบบปลอดภัย (Read-only / ไม่กดปุ่มบันทึกลิงก์ตัวอย่างลงฐานข้อมูลจริง)
 */
async function main() {
  const timingData = loadTimings("ep04-shorturl");
  const byId = Object.fromEntries(timingData.scenes.map((s) => [s.id, s]));

  console.log(`🎬 เริ่มอัดวิดีโอ 16:9 HD (ระบบย่อลิงก์ Short URL) — ${(timingData.totalDurationMs / 1000).toFixed(1)} วินาที`);
  const recorderStartMs = Date.now();
  const recorder = await startDesktopRecorder("ep04-shorturl");
  const { page } = recorder;

  try {
    // เตรียมโหลดหน้าแรก Dashboard รอไว้เบื้องหลัง Intro Card
    await page.goto(`${BASE_URL}/dashboard`, { waitUntil: "networkidle" });
    const startOffsetSec = Math.max(0, (Date.now() - recorderStartMs) / 1000);
    fs.writeFileSync("video-recordings/ep04-shorturl-offset.txt", startOffsetSec.toFixed(3), "utf-8");

    // ─── SCENE 1: INTRO CARD ───
    await runTimedScene(page, byId.intro, async () => {
      await showFullCard(page, byId.intro, "intro");
    });

    // ─── SCENE 2: NAVIGATE FROM DASHBOARD -> SIDEBAR -> Short URL ───
    await runTimedScene(page, byId.navigate, async () => {
      await hideFullCard(page);
      await pause(550);
      await showCallout(page, byId.navigate);
      await pause(1500);
      await navigateFromSidebar(page, "เครื่องมือ & Tools", "Short URL");
      await page.getByText("ระบบย่อลิงก์ราชการอัจฉริยะ (Short URL)").waitFor({ state: "visible", timeout: 20000 });
    });

    // ─── SCENE 3: BENEFIT 1 — OFFICIAL DOMAIN & CUSTOM ALIAS ───
    await runTimedScene(page, byId.benefit1, async () => {
      await showCallout(page, byId.benefit1);
      const urlInput = page.locator("#shorturl-target-input");
      await typeSlowly(page, urlInput, "https://docs.google.com/forms/d/e/1FAIpQLSe-kpp-register/viewform", 22, 600);

      const titleInput = page.locator("#shorturl-title-input");
      await typeSlowly(page, titleInput, "แบบลงทะเบียนประชุม พมจ.กำแพงเพชร", 28, 600);

      const slugInput = page.locator("#shorturl-slug-input");
      await typeSlowly(page, slugInput, "kpp-meet69", 35, 1000);

      // กดโชว์ปุ่มสุ่มรหัส 6 ตัว แล้วพิมพ์กลับเป็นชื่อจำง่าย
      const randomBtn = page.getByRole("button", { name: /สุ่มรหัส 6 ตัว/ });
      await tapWithHighlight(page, randomBtn, 1600);
      await typeSlowly(page, slugInput, "kpp-meet69", 30, 1200);
    });

    // ─── SCENE 4: BENEFIT 2 — HTTP 307 DYNAMIC LINK (EDIT TARGET ANYTIME) ───
    await runTimedScene(page, byId.benefit2, async () => {
      await showCallout(page, byId.benefit2);
      const dynamicBadge = page.getByText("HTTP 307 Dynamic", { exact: true }).first();
      await spotlightElement(page, dynamicBadge);
      await pause(2800);
      await clearSpotlight(page);

      const registryHeading = page.getByText("2. สารบบลิงก์ย่อของสำนักงาน", { exact: true }).first().locator("..");
      await spotlightElement(page, registryHeading);
      await pause(3000);
      await clearSpotlight(page);
    });

    // ─── SCENE 5: BENEFIT 3 — OFFICE REGISTRY, FILTERS & CLICK ANALYTICS ───
    await runTimedScene(page, byId.benefit3, async () => {
      await showCallout(page, byId.benefit3);

      const activeTab = page.getByRole("button", { name: "ใช้งานอยู่" });
      if (await activeTab.isVisible().catch(() => false)) {
        await tapWithHighlight(page, activeTab, 1800);
      }

      const mineTab = page.getByRole("button", { name: "เฉพาะของฉัน" });
      if (await mineTab.isVisible().catch(() => false)) {
        await tapWithHighlight(page, mineTab, 1800);
      }

      const allOfficeTab = page.getByRole("button", { name: "ทั้งสำนักงาน" });
      if (await allOfficeTab.isVisible().catch(() => false)) {
        await tapWithHighlight(page, allOfficeTab, 1200);
      }

      const allStatusTab = page.getByRole("button", { name: "ทั้งหมด" }).first();
      if (await allStatusTab.isVisible().catch(() => false)) {
        await tapWithHighlight(page, allStatusTab, 1200);
      }

      const clickBadge = page.getByText(/คลิกแล้ว/).first();
      if (await clickBadge.isVisible().catch(() => false)) {
        await spotlightElement(page, clickBadge);
        await pause(2500);
        await clearSpotlight(page);
      }
    });

    // ─── SCENE 6: BENEFIT 4 — 1-CLICK QUICK QR & A4 SIGNAGE INTEGRATION ───
    await runTimedScene(page, byId.benefit4, async () => {
      await showCallout(page, byId.benefit4);

      const a4Link = page.getByRole("link", { name: /แต่ง QR ป้าย A4/ }).first();
      if (await a4Link.isVisible().catch(() => false)) {
        await spotlightElement(page, a4Link);
        await pause(2600);
        await clearSpotlight(page);
      }

      const quickQrBtn = page.getByRole("button", { name: /QR ด่วน/ }).first();
      if (await quickQrBtn.isVisible().catch(() => false)) {
        await tapWithHighlight(page, quickQrBtn, 3600);
      } else {
        await pause(3000);
      }
    });

    // ─── SCENE 7: OUTRO CTA CARD ───
    await runTimedScene(page, byId.outro, async () => {
      await hideCallout(page);
      await showFullCard(page, byId.outro, "outro");
    });

    await pause(600);
  } catch (err) {
    console.error("⚠️ เกิดข้อผิดพลาดระหว่างอัดหน้าจอระบบ Short URL:", err);
  } finally {
    await recorder.finish();
  }
}

main();
