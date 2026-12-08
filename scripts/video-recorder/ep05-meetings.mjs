import {
  BASE_URL,
  loadTimings,
  startDesktopRecorder,
  ensureAuthenticatedDashboard,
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
 * Episode 5: ระบบการประชุมและนัดหมาย (Meetings) — 16:9 HD + Motion Effects + Bella eleven_v3
 * หมายเหตุ: สาธิตแบบปลอดภัย (Read-only / ไม่กดปุ่มบันทึกนัดหมายตัวอย่างลงฐานข้อมูลจริง)
 */
async function main() {
  const timingData = loadTimings("ep05-meetings");
  const byId = Object.fromEntries(timingData.scenes.map((s) => [s.id, s]));

  console.log(
    `🎬 เริ่มอัดวิดีโอ 16:9 HD ตอนที่ 5 (ระบบการประชุมและนัดหมาย) — ${(timingData.totalDurationMs / 1000).toFixed(1)} วินาที`
  );
  const recorder = await startDesktopRecorder("ep05-meetings");
  const { page } = recorder;

  try {
    // เตรียมโหลดหน้าแรก Dashboard รอไว้เบื้องหลัง Intro Card และเช็กสิทธิ์ Session
    await page.goto(`${BASE_URL}/dashboard`, { waitUntil: "networkidle" });
    await ensureAuthenticatedDashboard(page);
    recorder.markSceneStart();

    // ─── SCENE 1: INTRO CARD ───
    await runTimedScene(page, byId.intro, async () => {
      await showFullCard(page, byId.intro, "intro");
    });

    // ─── SCENE 2: NAVIGATE FROM DASHBOARD -> SIDEBAR -> การประชุม ───
    await runTimedScene(page, byId.navigate, async () => {
      await hideFullCard(page);
      await pause(500);
      await showCallout(page, byId.navigate);
      await pause(1000);
      await navigateFromSidebar(page, "งาน & บริการ", "การประชุม");
      await page.getByText("การประชุมและนัดหมาย (Meetings)").waitFor({ state: "visible", timeout: 20000 });
    });

    // ─── SCENE 3: BENEFIT 1 — 3 VIEWS & REAL-TIME ROOM AVAILABILITY ───
    await runTimedScene(page, byId.benefit1, async () => {
      await showCallout(page, byId.benefit1);

      const calendarTab = page.getByRole("button", { name: /ปฏิทินการประชุม/ });
      await spotlightElement(page, calendarTab.locator(".."));
      await pause(1800);
      await clearSpotlight(page);

      await tapWithHighlight(page, calendarTab, 4000);

      const roomsTab = page.getByRole("button", { name: /จองห้องประชุม/ }).first();
      await tapWithHighlight(page, roomsTab, 4800);

      const firstBookRoomBtn = page.getByRole("button", { name: /จองห้องประชุมนี้/ }).first();
      if (await firstBookRoomBtn.isVisible().catch(() => false)) {
        await spotlightElement(page, firstBookRoomBtn.locator("..").locator(".."));
        await pause(2200);
        await clearSpotlight(page);
      }
    });

    // ─── SCENE 4: BENEFIT 2 — OFFICIAL TEMPLATES, 24H & ROOM CONFLICT GUARD ───
    await runTimedScene(page, byId.benefit2, async () => {
      await showCallout(page, byId.benefit2);

      const firstBookRoomBtn = page.getByRole("button", { name: /จองห้องประชุมนี้/ }).first();
      if (await firstBookRoomBtn.isVisible().catch(() => false)) {
        await tapWithHighlight(page, firstBookRoomBtn, 900);
      } else {
        const createBtn = page.getByRole("button", { name: /จองห้อง \/ สร้างการประชุมใหม่/ });
        await tapWithHighlight(page, createBtn, 900);
      }

      await page.getByText("แม่แบบการประชุมราชการมาตรฐาน:").waitFor({ state: "visible", timeout: 10000 });

      const templateToggle = page.getByRole("button", { name: /เลือกแม่แบบ/ });
      await tapWithHighlight(page, templateToggle, 800);

      const monthlyTplBtn = page
        .getByRole("button", { name: /ประชุมประจำเดือนข้าราชการและเจ้าหน้าที่ พมจ\./ })
        .first();
      await tapWithHighlight(page, monthlyTplBtn, 1200);

      const multiDayTitle = page.getByText("การประชุมต่อเนื่องหลายวัน (Multi-day Continuous Meeting)");
      if (await multiDayTitle.isVisible().catch(() => false)) {
        await spotlightElement(page, multiDayTitle.locator("..").locator(".."));
        await pause(1700);
        await clearSpotlight(page);
      }

      const startTimeLabel = page.getByText("เวลาเริ่มต้น (24 ชม.)");
      if (await startTimeLabel.isVisible().catch(() => false)) {
        await spotlightElement(page, startTimeLabel.locator("..").locator(".."));
        await pause(1700);
        await clearSpotlight(page);
      }

      const selectHeadsBtn = page.getByRole("button", { name: "เฉพาะหัวหน้าฝ่าย" });
      if (await selectHeadsBtn.isVisible().catch(() => false)) {
        await tapWithHighlight(page, selectHeadsBtn, 1000);
      }

      // ปิด Modal โดยไม่บันทึก (Read-only safety)
      const cancelModalBtn = page.locator("form button:has-text('ยกเลิก')").last();
      await tapWithHighlight(page, cancelModalBtn, 500);
    });

    // ─── SCENE 5: BENEFIT 3 — MEETING DETAILS & 1-CLICK FORMAL INVITATION COPY ───
    await runTimedScene(page, byId.benefit3, async () => {
      await showCallout(page, byId.benefit3);

      const listTab = page.getByRole("button", { name: /รายการนัดหมาย/ }).first();
      await tapWithHighlight(page, listTab, 1200);

      let detailBtn = page.getByRole("button", { name: "รายละเอียด" }).first();
      if (!(await detailBtn.isVisible().catch(() => false))) {
        const allTab = page.getByRole("button", { name: /^ทั้งหมด \(/ }).first();
        if (await allTab.isVisible().catch(() => false)) {
          await tapWithHighlight(page, allTab, 1200);
        }
        detailBtn = page.getByRole("button", { name: "รายละเอียด" }).first();
      }

      if (await detailBtn.isVisible().catch(() => false)) {
        await tapWithHighlight(page, detailBtn, 1200);
        await page.getByText("รายละเอียดการประชุมและนัดหมาย").waitFor({ state: "visible", timeout: 10000 });

        const agendaHeading = page.getByText("ระเบียบวาระและรายละเอียดการประชุม:");
        if (await agendaHeading.isVisible().catch(() => false)) {
          await spotlightElement(page, agendaHeading.locator(".."));
          await pause(2200);
          await clearSpotlight(page);
        }

        const attendeesHeading = page.getByText(/ผู้เข้าร่วมประชุม \(/);
        if (await attendeesHeading.isVisible().catch(() => false)) {
          await smoothScrollTo(page, attendeesHeading, 1300);
        }

        const copyInviteBtn = page.getByRole("button", { name: /คัดลอกข้อความเชิญ/ });
        if (await copyInviteBtn.isVisible().catch(() => false)) {
          await tapWithHighlight(page, copyInviteBtn, 2200);
        }
      } else {
        await pause(4000);
      }
    });

    // ─── SCENE 6: BENEFIT 4 — GOOGLE CALENDAR, OUTLOOK & .ICS EXPORT ───
    await runTimedScene(page, byId.benefit4, async () => {
      await showCallout(page, byId.benefit4);

      const syncBox = page.getByText("บันทึกลงปฏิทินตามมาตรฐานสากล (Calendar Sync):");
      if (await syncBox.isVisible().catch(() => false)) {
        await spotlightElement(page, syncBox.locator(".."));
        await pause(4000);
        await clearSpotlight(page);

        const closeModalBtn = page.getByRole("button", { name: "ปิดหน้าต่าง" });
        if (await closeModalBtn.isVisible().catch(() => false)) {
          await tapWithHighlight(page, closeModalBtn, 900);
        }
      }

      const exportAllBtn = page.getByRole("button", { name: /ส่งออกปฏิทิน \(\.ics\)/ }).first();
      if (await exportAllBtn.isVisible().catch(() => false)) {
        await spotlightElement(page, exportAllBtn);
        await pause(3200);
        await clearSpotlight(page);
      } else {
        await pause(2500);
      }
    });

    // ─── SCENE 7: OUTRO CTA CARD ───
    await runTimedScene(page, byId.outro, async () => {
      await hideCallout(page);
      await showFullCard(page, byId.outro, "outro");
    });

    await pause(600);
  } catch (err) {
    console.error("⚠️ เกิดข้อผิดพลาดระหว่างอัดหน้าจอตอนที่ 5 (ระบบการประชุมและนัดหมาย):", err);
    process.exitCode = 1;
  } finally {
    await recorder.finish();
  }
}

main();
