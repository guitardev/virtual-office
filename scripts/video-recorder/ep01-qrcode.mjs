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
 * Episode 1: ระบบสร้าง QR Code & ป้ายประชาสัมพันธ์ A4 ทางการ (16:9 HD + Motion Effects + Synced Voiceover)
 */
async function main() {
  const timingData = loadTimings("ep01-qrcode");
  const byId = Object.fromEntries(timingData.scenes.map((s) => [s.id, s]));

  console.log(`🎬 เริ่มอัดวิดีโอ 16:9 HD พร้อม Motion Effects (${(timingData.totalDurationMs / 1000).toFixed(1)} วินาที)`);
  const recorderStartMs = Date.now();
  const recorder = await startDesktopRecorder("ep01-qrcode");
  const { page } = recorder;

  try {
    // เตรียมโหลดหน้าแรก Dashboard รอไว้เบื้องหลัง Intro Card
    await page.goto(`${BASE_URL}/dashboard`, { waitUntil: "networkidle" });
    const startOffsetSec = Math.max(0, (Date.now() - recorderStartMs) / 1000);
    const fs = await import("node:fs");
    fs.writeFileSync("video-recordings/ep01-qrcode-offset.txt", startOffsetSec.toFixed(3), "utf-8");

    // ─── SCENE 1: INTRO CARD (Motion Title) ───
    await runTimedScene(page, byId.intro, async () => {
      await showFullCard(page, byId.intro, "intro");
    });

    // ─── SCENE 2: NAVIGATE FROM DASHBOARD -> SIDEBAR -> QR CODE ───
    await runTimedScene(page, byId.navigate, async () => {
      await hideFullCard(page);
      await pause(550);
      await showCallout(page, byId.navigate);
      await pause(1500);
      await navigateFromSidebar(page, "เครื่องมือ & Tools", "QR Code");
      await page.getByText("โปรแกรมสร้าง QR Code").waitFor({ state: "visible", timeout: 15000 });
    });

    // ─── SCENE 3: BENEFIT 1 — STATIC QR 100% PERMANENT ───
    await runTimedScene(page, byId.benefit1, async () => {
      await showCallout(page, byId.benefit1);
      const headerBox = page.getByText("โปรแกรมสร้าง QR Code").locator("..").locator("..");
      await spotlightElement(page, headerBox);
      await pause(2800);
      await clearSpotlight(page);
    });

    // ─── SCENE 4: BENEFIT 2 — 8 GOVERNMENT DATA TYPES ───
    await runTimedScene(page, byId.benefit2, async () => {
      await showCallout(page, byId.benefit2);
      const vcardBtn = page.getByRole("button", { name: /นามบัตรข้าราชการ/ });
      await tapWithHighlight(page, vcardBtn, 2200);

      const promptPayBtn = page.getByRole("button", { name: /พร้อมเพย์ EMVCo/ });
      await tapWithHighlight(page, promptPayBtn, 2000);

      const wifiBtn = page.getByRole("button", { name: /Wi-Fi สำนักงาน/ });
      await tapWithHighlight(page, wifiBtn, 1600);

      const urlBtn = page.getByRole("button", { name: /เว็บไซต์ \/ URL/ });
      await tapWithHighlight(page, urlBtn, 700);
    });

    // ─── SCENE 5: BENEFIT 3 — OFFICIAL EMBLEMS + BANNER + COLOR ───
    await runTimedScene(page, byId.benefit3, async () => {
      await showCallout(page, byId.benefit3);
      const urlInput = page.locator('input[type="url"]');
      await typeSlowly(page, urlInput, "https://kamphaengphet.m-society.go.th/register", 28, 700);

      const garudaBtn = page.getByRole("button", { name: /ตราครุฑราชการ/ });
      await tapWithHighlight(page, garudaBtn, 1500);

      const msoBtn = page.getByRole("button", { name: /ตรากระทรวง พม\./ });
      await tapWithHighlight(page, msoBtn, 1500);

      const bannerBtn = page.getByRole("button", { name: "ป้ายแถบด้านล่าง" });
      await tapWithHighlight(page, bannerBtn, 800);

      const presetBtn = page.getByRole("button", { name: "สแกนเพื่อลงทะเบียน" });
      await tapWithHighlight(page, presetBtn, 1100);

      const bluePreset = page.getByRole("button", { name: /น้ำเงิน พม\./ });
      await tapWithHighlight(page, bluePreset, 1200);
    });

    // ─── SCENE 6: BENEFIT 4 — PNG 4K & SVG VECTOR FOR VINYL ───
    await runTimedScene(page, byId.benefit4_export, async () => {
      await showCallout(page, byId.benefit4_export);
      const svgBtn = page.getByRole("button", { name: /ส่งออกไฟล์ SVG/ });
      await spotlightElement(page, svgBtn);
      await pause(3500);
      await clearSpotlight(page);
    });

    // ─── SCENE 7: KILLER FEATURE — A4 OFFICIAL SIGNAGE PDF ───
    await runTimedScene(page, byId.benefit4_a4, async () => {
      await showCallout(page, byId.benefit4_a4);
      const a4Btn = page.getByRole("button", { name: /ป้ายประชาสัมพันธ์ A4/ }).last();
      await tapWithHighlight(page, a4Btn, 1600);

      const a4Sheet = page.locator("#printable-a4-signage");
      await smoothScrollTo(page, a4Sheet, 1800);
      await spotlightElement(page, a4Sheet);
      await pause(2800);
      await clearSpotlight(page);
    });

    // ─── SCENE 8: OUTRO CTA CARD ───
    await runTimedScene(page, byId.outro, async () => {
      await hideCallout(page);
      await showFullCard(page, byId.outro, "outro");
    });

    await pause(600);
  } catch (err) {
    console.error("⚠️ เกิดข้อผิดพลาดระหว่างอัดหน้าจอ:", err);
  } finally {
    await recorder.finish();
  }
}

main();
