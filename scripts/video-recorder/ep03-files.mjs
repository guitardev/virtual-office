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
 * Episode 3: คลังเอกสารราชการ (Synology File Station) — 16:9 HD + Motion Effects + Bella eleven_v3
 * หมายเหตุ: สาธิตแบบปลอดภัย (Read-only / ไม่สร้าง ลบ หรือแก้ไขไฟล์จริงบน Synology NAS)
 */
async function main() {
  const timingData = loadTimings("ep03-files");
  const byId = Object.fromEntries(timingData.scenes.map((s) => [s.id, s]));

  console.log(`🎬 เริ่มอัดวิดีโอ 16:9 HD ตอนที่ 3 (คลังเอกสาร NAS) — ${(timingData.totalDurationMs / 1000).toFixed(1)} วินาที`);
  const recorderStartMs = Date.now();
  const recorder = await startDesktopRecorder("ep03-files");
  const { page } = recorder;

  try {
    // เตรียมโหลดหน้าแรก Dashboard รอไว้เบื้องหลัง Intro Card
    await page.goto(`${BASE_URL}/dashboard`, { waitUntil: "networkidle" });
    const startOffsetSec = Math.max(0, (Date.now() - recorderStartMs) / 1000);
    fs.writeFileSync("video-recordings/ep03-files-offset.txt", startOffsetSec.toFixed(3), "utf-8");

    // ─── SCENE 1: INTRO CARD ───
    await runTimedScene(page, byId.intro, async () => {
      await showFullCard(page, byId.intro, "intro");
    });

    // ─── SCENE 2: NAVIGATE FROM DASHBOARD -> SIDEBAR -> เอกสาร NAS ───
    await runTimedScene(page, byId.navigate, async () => {
      await hideFullCard(page);
      await pause(550);
      await showCallout(page, byId.navigate);
      await pause(1500);
      await navigateFromSidebar(page, "คลังข้อมูล", "เอกสาร NAS");
      await page.getByText("คลังเอกสารราชการ (Synology File Station)").waitFor({ state: "visible", timeout: 20000 });
    });

    // ─── SCENE 3: BENEFIT 1 — ON-PREMISE NAS SECURITY & DSM PERMISSIONS ───
    await runTimedScene(page, byId.benefit1, async () => {
      await showCallout(page, byId.benefit1);
      const headerCard = page.getByText("คลังเอกสารราชการ (Synology File Station)").locator("..").locator("..");
      await spotlightElement(page, headerCard);
      await pause(3200);
      await clearSpotlight(page);

      const rootBtn = page.getByRole("button", { name: /โฟลเดอร์ที่ได้รับสิทธิ์/ });
      if (await rootBtn.isVisible().catch(() => false)) {
        await spotlightElement(page, rootBtn);
        await pause(2400);
        await clearSpotlight(page);
      }
    });

    // ─── SCENE 4: BENEFIT 2 — WORK ANYWHERE & BROWSE SHARED FOLDER ───
    await runTimedScene(page, byId.benefit2, async () => {
      await showCallout(page, byId.benefit2);
      // คลิกเปิดโฟลเดอร์แชร์จริง (เช่น กลุ่มนโยบายและวิชาการ หรือโฟลเดอร์แรกที่มีปุ่ม เปิด →)
      const targetFolder = page
        .locator("button, div.cursor-pointer")
        .filter({ hasText: "กลุ่มนโยบายและวิชาการ" })
        .first();
      const anyFolder = page
        .locator("button, div.cursor-pointer")
        .filter({ hasText: "อนุญาตเข้าถึง" })
        .first();

      if (await targetFolder.isVisible().catch(() => false)) {
        await tapWithHighlight(page, targetFolder, 2800);
      } else if (await anyFolder.isVisible().catch(() => false)) {
        await tapWithHighlight(page, anyFolder, 2800);
      } else {
        await pause(2500);
      }
      await pause(1200);
    });

    // ─── SCENE 5: BENEFIT 3 — QUICK FILTERS (FILE TYPE & FISCAL YEAR) & SEARCH ───
    await runTimedScene(page, byId.benefit3, async () => {
      await showCallout(page, byId.benefit3);

      const pdfFilter = page.getByRole("button", { name: /PDF \/ เอกสาร/ });
      if (await pdfFilter.isVisible().catch(() => false)) {
        await tapWithHighlight(page, pdfFilter, 1800);
      }

      const excelFilter = page.getByRole("button", { name: /Excel \/ สเปรดชีต/ });
      if (await excelFilter.isVisible().catch(() => false)) {
        await tapWithHighlight(page, excelFilter, 1600);
      }

      const allFilter = page.getByRole("button", { name: /ทั้งหมด/ }).first();
      if (await allFilter.isVisible().catch(() => false)) {
        await tapWithHighlight(page, allFilter, 1000);
      }

      const yr2569 = page.getByRole("button", { name: "ปี 2569" });
      if (await yr2569.isVisible().catch(() => false)) {
        await tapWithHighlight(page, yr2569, 1800);
      }

      const allYr = page.getByRole("button", { name: "ทุกปีงบ" });
      if (await allYr.isVisible().catch(() => false)) {
        await tapWithHighlight(page, allYr, 1000);
      }

      const searchInput = page.locator('input[placeholder*="ค้นหาในโฟลเดอร์"]');
      if (await searchInput.isVisible().catch(() => false)) {
        await spotlightElement(page, searchInput);
        await pause(2200);
        await clearSpotlight(page);
      }
    });

    // ─── SCENE 6: BENEFIT 4 — DIRECT UPLOAD, NEW FOLDER & INSTANT PREVIEW ───
    await runTimedScene(page, byId.benefit4, async () => {
      await showCallout(page, byId.benefit4);

      const uploadBtn = page.getByRole("button", { name: /อัปโหลดไฟล์/ });
      if (await uploadBtn.isVisible().catch(() => false)) {
        await spotlightElement(page, uploadBtn);
        await pause(2800);
        await clearSpotlight(page);
      }

      const newFolderBtn = page.getByRole("button", { name: /สร้างโฟลเดอร์/ });
      if (await newFolderBtn.isVisible().catch(() => false)) {
        await spotlightElement(page, newFolderBtn);
        await pause(2500);
        await clearSpotlight(page);
      }

      const refreshBtn = page.locator('button[title="รีเฟรชข้อมูล"]');
      if (await refreshBtn.isVisible().catch(() => false)) {
        await smoothScrollTo(page, refreshBtn, 1200);
      }
    });

    // ─── SCENE 7: OUTRO CTA CARD ───
    await runTimedScene(page, byId.outro, async () => {
      await hideCallout(page);
      await showFullCard(page, byId.outro, "outro");
    });

    await pause(600);
  } catch (err) {
    console.error("⚠️ เกิดข้อผิดพลาดระหว่างอัดหน้าจอตอนที่ 3:", err);
  } finally {
    await recorder.finish();
  }
}

main();
