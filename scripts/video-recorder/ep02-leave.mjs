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
  navigateFromSidebar,
} from "./recorder-utils.mjs";

/**
 * Episode 2: ระบบใบลาอิเล็กทรอนิกส์ (16:9 HD + Motion Effects + Synced ElevenLabs v3 Bella)
 * หมายเหตุ: สาธิตแบบปลอดภัย (Read-only / ไม่กดปุ่มส่งใบลาจริงลงฐานข้อมูล)
 */
async function main() {
  const timingData = loadTimings("ep02-leave");
  const byId = Object.fromEntries(timingData.scenes.map((s) => [s.id, s]));

  console.log(`🎬 เริ่มอัดวิดีโอ 16:9 HD ตอนที่ 2 (ระบบใบลา) — ${(timingData.totalDurationMs / 1000).toFixed(1)} วินาที`);
  const recorderStartMs = Date.now();
  const recorder = await startDesktopRecorder("ep02-leave");
  const { page } = recorder;

  try {
    // เตรียมโหลดหน้าแรก Dashboard รอไว้เบื้องหลัง Intro Card
    await page.goto(`${BASE_URL}/dashboard`, { waitUntil: "networkidle" });
    const startOffsetSec = Math.max(0, (Date.now() - recorderStartMs) / 1000);
    fs.writeFileSync("video-recordings/ep02-leave-offset.txt", startOffsetSec.toFixed(3), "utf-8");

    // ─── SCENE 1: INTRO CARD ───
    await runTimedScene(page, byId.intro, async () => {
      await showFullCard(page, byId.intro, "intro");
    });

    // ─── SCENE 2: NAVIGATE FROM DASHBOARD -> SIDEBAR -> ระบบใบลา ───
    await runTimedScene(page, byId.navigate, async () => {
      await hideFullCard(page);
      await pause(550);
      await showCallout(page, byId.navigate);
      await pause(1500);
      await navigateFromSidebar(page, "งาน & บริการ", "ระบบใบลา");
      await page.getByText("เลือกแบบฟอร์มการลา").waitFor({ state: "visible", timeout: 20000 });
    });

    // ─── SCENE 3: BENEFIT 1 — 3 OFFICIAL FORMS ───
    await runTimedScene(page, byId.benefit1, async () => {
      await showCallout(page, byId.benefit1);
      const vacationBtn = page.getByRole("button", { name: /แบบฟอร์ม 2: ใบลาพักผ่อน/ });
      await tapWithHighlight(page, vacationBtn, 2800);

      const cancelBtn = page.getByRole("button", { name: /แบบฟอร์ม 3: ขอยกเลิกวันลา/ });
      await tapWithHighlight(page, cancelBtn, 2600);

      const generalBtn = page.getByRole("button", { name: /แบบฟอร์ม 1: ป่วย \/ กิจ \/ คลอด/ });
      await tapWithHighlight(page, generalBtn, 1200);
    });

    // ─── SCENE 4: BENEFIT 2 — AUTO WORKING DAYS, HOLIDAYS, HALF-DAY ───
    await runTimedScene(page, byId.benefit2, async () => {
      await showCallout(page, byId.benefit2);
      const calcLabel = page.getByText("จำนวนวันลาสุทธิ (คำนวณอัตโนมัติ)");
      await spotlightElement(page, calcLabel.locator(".."));
      await pause(2800);
      await clearSpotlight(page);

      // กดโชว์ปุ่มลาครึ่งวันเช้า -> กลับมาเต็มวัน (ถ้ามีให้เลือก)
      const morningBtn = page.getByRole("button", { name: /ครึ่งวันเช้า/ });
      if (await morningBtn.isVisible().catch(() => false)) {
        await tapWithHighlight(page, morningBtn, 2200);
        const fullBtn = page.getByRole("button", { name: /เต็มวัน/ });
        if (await fullBtn.isVisible().catch(() => false)) {
          await tapWithHighlight(page, fullBtn, 1200);
        }
      }

      // เลื่อนให้เห็นส่วนประวัติการลาครั้งสุดท้าย (ดึงอัตโนมัติ)
      const lastLeaveBox = page.getByText(/ประวัติการลาครั้งสุดท้าย/);
      if (await lastLeaveBox.isVisible().catch(() => false)) {
        await spotlightElement(page, lastLeaveBox.locator("..").locator(".."));
        await pause(2800);
        await clearSpotlight(page);
      }
    });

    // ─── SCENE 5: BENEFIT 3 — ATTACHMENT & DIGITAL SIGNATURE PAD ───
    await runTimedScene(page, byId.benefit3, async () => {
      await showCallout(page, byId.benefit3);
      const attachLabel = page.getByText(/เอกสารประกอบ \/ ใบรับรองแพทย์/);
      if (await attachLabel.isVisible().catch(() => false)) {
        await smoothScrollTo(page, attachLabel, 1800);
      }

      const sigLabel = page.getByText(/ลายมือชื่อผู้ขอลา/);
      await spotlightElement(page, sigLabel.locator(".."));
      await pause(3500);
      await clearSpotlight(page);
    });

    // ─── SCENE 6: BENEFIT 4 — MY LEAVES (3-STEP TRACKING & A4/PDF/WORD) ───
    await runTimedScene(page, byId.benefit4, async () => {
      await showCallout(page, byId.benefit4);
      const myTab = page.getByRole("button", { name: /ใบลาของฉัน/ });
      await tapWithHighlight(page, myTab, 2200);

      // ถ้ามีรายการใบลาของฉัน ให้ไฮไลต์และลองเปิดดูตัวอย่าง A4
      const previewBtn = page.getByRole("button", { name: /ดูตัวอย่าง A4/ }).first();
      if (await previewBtn.isVisible().catch(() => false)) {
        await spotlightElement(page, previewBtn.locator(".."));
        await pause(2400);
        await clearSpotlight(page);
        await tapWithHighlight(page, previewBtn, 3200);
        // ปิด Modal ตัวอย่างก่อนเข้า Outro
        const closeBtn = page.getByRole("button", { name: /ปิด|✕/ }).first();
        if (await closeBtn.isVisible().catch(() => false)) {
          await closeBtn.click();
        }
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
    console.error("⚠️ เกิดข้อผิดพลาดระหว่างอัดหน้าจอตอนที่ 2:", err);
  } finally {
    await recorder.finish();
  }
}

main();
