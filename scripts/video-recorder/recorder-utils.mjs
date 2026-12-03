import { chromium } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";

export const BASE_URL = process.env.BASE_URL || "https://smso.site";
export const AUTH_FILE = path.resolve("scripts/video-recorder/.auth/storage-state.json");
export const OUTPUT_DIR = path.resolve("video-recordings");

export function ensureAuthExists() {
  if (!fs.existsSync(AUTH_FILE)) {
    console.error("❌ ยังไม่พบ Session การล็อกอิน!");
    console.error("👉 กรุณารันคำสั่งนี้ก่อนเพื่อกรอก User/Password เอง:");
    console.error("   node scripts/video-recorder/login.mjs\n");
    process.exit(1);
  }
}

export function loadTimings(prefix) {
  const timingsPath = path.join(OUTPUT_DIR, `${prefix}-timings.json`);
  if (!fs.existsSync(timingsPath)) {
    console.error(`❌ ไม่พบไฟล์ไทม์ไลน์เสียงบรรยาย: ${timingsPath}`);
    process.exit(1);
  }
  return JSON.parse(fs.readFileSync(timingsPath, "utf-8"));
}

/**
 * เปิดเบราว์เซอร์แนวนอน 16:9 HD (1280x720) พร้อมระบบ:
 * - Frame Heartbeat (ไม่กระตุก/ไม่ข้ามเฟรม)
 * - Motion Effects Overlays (Intro/Outro Card, Animated Callout Banner, Spotlight Ring, Thai Captions, Smooth Cursor)
 */
export async function startDesktopRecorder(episodeName) {
  ensureAuthExists();
  fs.mkdirSync(OUTPUT_DIR, { recursive: true });

  const browser = await chromium.launch({
    headless: false,
    args: [
      "--window-size=1300,790",
      "--window-position=80,40",
      "--disable-gpu-vsync",
    ],
  });

  const context = await browser.newContext({
    storageState: AUTH_FILE,
    viewport: { width: 1280, height: 720 },
    deviceScaleFactor: 1,
    locale: "th-TH",
    recordVideo: {
      dir: OUTPUT_DIR,
      size: { width: 1280, height: 720 },
    },
  });

  const page = await context.newPage();
  const videoStartMs = Date.now(); // Playwright starts video capture when newPage() is created

  await page.addInitScript(() => {
    const STYLE_ID = "__motion_fx_styles";
    function ensureStyles() {
      if (document.getElementById(STYLE_ID)) return;
      const style = document.createElement("style");
      style.id = STYLE_ID;
      style.textContent = `
        @keyframes __fxFadeSlideUp {
          from { opacity: 0; transform: translateY(22px) scale(0.97); }
          to   { opacity: 1; transform: translateY(0) scale(1); }
        }
        @keyframes __fxSlideInRight {
          from { opacity: 0; transform: translateX(48px); }
          to   { opacity: 1; transform: translateX(0); }
        }
        @keyframes __fxPulseRing {
          0%   { box-shadow: 0 0 0 0 rgba(20, 184, 166, 0.7), 0 0 24px rgba(20, 184, 166, 0.45); }
          70%  { box-shadow: 0 0 0 14px rgba(20, 184, 166, 0), 0 0 28px rgba(20, 184, 166, 0.25); }
          100% { box-shadow: 0 0 0 0 rgba(20, 184, 166, 0), 0 0 24px rgba(20, 184, 166, 0.45); }
        }
        @keyframes __fxShimmer {
          0%   { background-position: 0% 50%; }
          50%  { background-position: 100% 50%; }
          100% { background-position: 0% 50%; }
        }
        #__fx_overlay_root {
          position: fixed;
          inset: 0;
          pointer-events: none;
          z-index: 2147483640;
          font-family: "Sarabun", "Noto Sans Thai", "Segoe UI", Tahoma, sans-serif;
        }
      `;
      document.head?.appendChild(style);
    }

    function ensureRoot() {
      ensureStyles();
      let root = document.getElementById("__fx_overlay_root");
      if (!root && document.body) {
        root = document.createElement("div");
        root.id = "__fx_overlay_root";
        document.body.appendChild(root);
      }
      return root;
    }

    // Continuous 1x1px heartbeat so Playwright screencast never drops frames
    function startHeartbeat() {
      if (!document.body || document.getElementById("__video_heartbeat")) return;
      const hb = document.createElement("div");
      hb.id = "__video_heartbeat";
      hb.style.cssText = "position:fixed;right:0;bottom:0;width:2px;height:2px;pointer-events:none;z-index:2147483630;";
      document.body.appendChild(hb);
      let tick = 0;
      function pulse() {
        tick = (tick + 1) % 2;
        hb.style.backgroundColor = tick === 0 ? "rgba(0,0,0,0.01)" : "rgba(255,255,255,0.01)";
        requestAnimationFrame(pulse);
      }
      requestAnimationFrame(pulse);
    }

    window.addEventListener("DOMContentLoaded", () => {
      ensureRoot();
      startHeartbeat();
    });

    function escapeHtml(str) {
      return String(str ?? "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;");
    }

    // Full-screen animated Title / Outro Card
    window.__showFullCard = ({ badge, title, subtitle, mode = "intro" }) => {
      const root = ensureRoot();
      if (!root) return;
      startHeartbeat();
      let card = document.getElementById("__fx_full_card");
      if (!card) {
        card = document.createElement("div");
        card.id = "__fx_full_card";
        root.appendChild(card);
      }
      const isOutro = mode === "outro";
      card.style.cssText = `
        position: fixed; inset: 0;
        display: flex; flex-direction: column; align-items: center; justify-content: center; text-align: center;
        padding: 48px 80px;
        background: linear-gradient(135deg, #0f172a 0%, #134e4a 50%, #1e1b4b 100%);
        background-size: 200% 200%;
        animation: __fxShimmer 8s ease infinite, __fxFadeSlideUp 0.5s ease-out;
        color: #ffffff;
        z-index: 2147483644;
        transition: opacity 0.45s ease-out;
        opacity: 1;
      `;
      card.innerHTML = `
        <div style="
          display:inline-flex; align-items:center; gap:10px;
          padding:10px 24px; border-radius:999px;
          background:rgba(20,184,166,0.22); border:1.5px solid rgba(94,234,212,0.5);
          color:#99f6e4; font-size:20px; font-weight:700; letter-spacing:0.4px;
          margin-bottom:26px; animation:__fxFadeSlideUp 0.55s ease-out;
        ">
          <span>${isOutro ? "✨" : "🏛️"}</span>
          <span>${escapeHtml(badge)}</span>
        </div>
        <div style="
          font-size:48px; font-weight:900; line-height:1.28; max-width:980px;
          text-shadow: 0 8px 30px rgba(0,0,0,0.45);
          margin-bottom:20px; animation:__fxFadeSlideUp 0.7s ease-out;
        ">${escapeHtml(title)}</div>
        <div style="
          font-size:24px; font-weight:500; color:#cbd5e1; max-width:820px; line-height:1.5;
          animation:__fxFadeSlideUp 0.85s ease-out;
        ">${escapeHtml(subtitle)}</div>
        <div style="
          margin-top:34px; width:140px; height:5px; border-radius:999px;
          background:linear-gradient(90deg, #14b8a6, #38bdf8, #818cf8);
        "></div>
      `;
    };

    window.__hideFullCard = () => {
      const card = document.getElementById("__fx_full_card");
      if (card) {
        card.style.opacity = "0";
        setTimeout(() => card.remove(), 460);
      }
    };

    // Animated Top-Right Callout Banner (Motion Lower-Third / Benefit Badge)
    window.__showCallout = ({ badge, title, subtitle }) => {
      const root = ensureRoot();
      if (!root) return;
      startHeartbeat();
      let box = document.getElementById("__fx_callout");
      if (box) box.remove();

      box = document.createElement("div");
      box.id = "__fx_callout";
      box.style.cssText = `
        position: fixed; top: 18px; right: 20px; max-width: 470px;
        background: rgba(15, 23, 42, 0.90);
        backdrop-filter: blur(12px);
        border: 1.5px solid rgba(45, 212, 191, 0.55);
        border-left: 6px solid #14b8a6;
        border-radius: 16px;
        padding: 14px 20px;
        color: #ffffff;
        box-shadow: 0 16px 36px rgba(0,0,0,0.35);
        animation: __fxSlideInRight 0.45s cubic-bezier(0.22, 1, 0.36, 1);
        z-index: 2147483642;
      `;
      box.innerHTML = `
        <div style="font-size:13px; font-weight:800; color:#5eead4; text-transform:uppercase; letter-spacing:0.5px; margin-bottom:4px;">
          ${escapeHtml(badge)}
        </div>
        <div style="font-size:19px; font-weight:800; line-height:1.3; color:#ffffff; margin-bottom:3px;">
          ${escapeHtml(title)}
        </div>
        <div style="font-size:13.5px; color:#cbd5e1; line-height:1.35;">
          ${escapeHtml(subtitle)}
        </div>
      `;
      root.appendChild(box);
    };

    window.__hideCallout = () => {
      const box = document.getElementById("__fx_callout");
      if (box) box.remove();
    };

    // Synced Thai Subtitle Bar at Bottom Center
    window.__showCaption = (text) => {
      const root = ensureRoot();
      if (!root) return;
      let cap = document.getElementById("__fx_caption");
      if (!cap) {
        cap = document.createElement("div");
        cap.id = "__fx_caption";
        cap.style.cssText = `
          position: fixed; left: 50%; bottom: 18px; transform: translateX(-50%);
          max-width: 1080px; width: max-content;
          background: rgba(15, 23, 42, 0.88);
          border: 1px solid rgba(255,255,255,0.18);
          border-radius: 14px;
          padding: 10px 24px;
          color: #ffffff;
          font-size: 20px; font-weight: 700; text-align: center; line-height: 1.4;
          box-shadow: 0 10px 28px rgba(0,0,0,0.4);
          z-index: 2147483645;
          transition: opacity 0.25s ease;
        `;
        root.appendChild(cap);
      }
      cap.textContent = text || "";
      cap.style.opacity = text ? "1" : "0";
    };

    // Glowing Spotlight Ring around a target rect
    window.__showSpotlight = ({ x, y, width, height }) => {
      const root = ensureRoot();
      if (!root) return;
      let ring = document.getElementById("__fx_spotlight");
      if (ring) ring.remove();
      ring = document.createElement("div");
      ring.id = "__fx_spotlight";
      ring.style.cssText = `
        position: fixed;
        left: ${x - 6}px; top: ${y - 6}px;
        width: ${width + 12}px; height: ${height + 12}px;
        border: 3.5px solid #14b8a6;
        border-radius: 18px;
        animation: __fxPulseRing 1.4s ease-out infinite;
        z-index: 2147483641;
      `;
      root.appendChild(ring);
    };

    window.__hideSpotlight = () => {
      const ring = document.getElementById("__fx_spotlight");
      if (ring) ring.remove();
    };

    // Smooth visual cursor & click ripple
    function ensureCursor() {
      const root = ensureRoot();
      let cursor = document.getElementById("__demo_cursor");
      if (!cursor && root) {
        cursor = document.createElement("div");
        cursor.id = "__demo_cursor";
        cursor.style.cssText = `
          position:fixed; left:640px; top:360px; width:20px; height:20px;
          margin-left:-10px; margin-top:-10px; border-radius:9999px;
          background:rgba(244,63,94,0.9); border:3px solid #fff;
          box-shadow:0 3px 10px rgba(0,0,0,0.35); pointer-events:none;
          z-index:2147483647;
        `;
        root.appendChild(cursor);
      }
      return cursor;
    }

    window.__setCursorPos = (x, y) => {
      const cursor = ensureCursor();
      if (cursor) {
        cursor.style.left = `${x}px`;
        cursor.style.top = `${y}px`;
      }
    };

    window.__showTapHighlight = (x, y) => {
      window.__setCursorPos(x, y);
      const root = ensureRoot();
      if (!root) return;
      const dot = document.createElement("div");
      dot.style.cssText = `
        position:fixed; left:${x - 24}px; top:${y - 24}px; width:48px; height:48px;
        border-radius:9999px; border:4px solid #f43f5e; background:rgba(244,63,94,0.22);
        pointer-events:none; z-index:2147483646;
        transition:transform 0.4s ease-out, opacity 0.4s ease-out;
        transform:scale(0.5); opacity:1;
      `;
      root.appendChild(dot);
      requestAnimationFrame(() => {
        dot.style.transform = "scale(1.55)";
        dot.style.opacity = "0";
      });
      setTimeout(() => dot.remove(), 450);
    };
  });

  page.__lastCursor = { x: 640, y: 360 };

  return {
    browser,
    context,
    page,
    videoStartMs,
    markSceneStart() {
      const now = Date.now();
      const offsetSec = Math.max(0, (now - videoStartMs) / 1000);
      const offsetPath = path.join(OUTPUT_DIR, `${episodeName}-offset.txt`);
      fs.writeFileSync(offsetPath, offsetSec.toFixed(3), "utf-8");
      page.__timelineStartMs = now;
      return offsetSec;
    },
    async finish() {
      const video = page.video();
      await context.close();
      await browser.close();

      if (video) {
        const rawPath = await video.path();
        const finalPath = path.join(OUTPUT_DIR, `${episodeName}-motion-raw.webm`);
        if (fs.existsSync(finalPath)) fs.unlinkSync(finalPath);
        fs.renameSync(rawPath, finalPath);
        console.log(`\n🎬 บันทึกวิดีโอพร้อม Motion Effects สำเร็จแล้ว: ${finalPath}`);
        return finalPath;
      }
      return null;
    },
  };
}

export async function pause(ms) {
  if (ms <= 0) return;
  return new Promise((r) => setTimeout(r, ms));
}

/**
 * ตรวจสอบว่า Session ยังใช้งานได้ (เข้าสู่ Dashboard แล้ว ไม่ถูกดีดกลับหน้า Login)
 */
export async function ensureAuthenticatedDashboard(page) {
  const sidebar = page.locator("aside:visible").first();
  const visible = await sidebar.isVisible().catch(() => false);
  if (!visible) {
    try {
      await sidebar.waitFor({ state: "visible", timeout: 6000 });
    } catch {
      throw new Error(
        "Session การล็อกอินหมดอายุหรือไม่พบหน้า Dashboard — กรุณารัน `node scripts/video-recorder/login.mjs` ใหม่ก่อนอัดวิดีโอ"
      );
    }
  }
}

/**
 * รันฉากพร้อมจับเวลาอ้างอิงจาก Timeline กลาง (ป้องกันเวลาคลาดเคลื่อนสะสมเมื่อฉากก่อนหน้าโหลดช้า)
 */
export async function runTimedScene(page, scene, actionFn) {
  if (!page.__timelineStartMs) {
    page.__timelineStartMs = Date.now();
  }
  await page.evaluate((cap) => window.__showCaption?.(cap), scene.caption || "");
  if (actionFn) {
    await actionFn();
  }
  const targetEndMs =
    typeof scene.startMs === "number"
      ? page.__timelineStartMs + scene.startMs + scene.totalDurationMs
      : Date.now();
  const remaining = targetEndMs - Date.now();
  if (remaining > 0) {
    await pause(remaining);
  } else if (remaining < -250) {
    console.warn(`⚠️ ฉาก "${scene.id}" ใช้เวลาเกินกำหนด ${Math.abs(remaining)}ms`);
  }
}

export async function showFullCard(page, scene, mode = "intro") {
  await page.evaluate(({ s, m }) => window.__showFullCard?.({ ...s, mode: m }), { s: scene, m: mode });
}

export async function hideFullCard(page) {
  await page.evaluate(() => window.__hideFullCard?.());
}

export async function showCallout(page, scene) {
  await page.evaluate((s) => window.__showCallout?.(s), scene);
}

export async function hideCallout(page) {
  await page.evaluate(() => window.__hideCallout?.());
}

export async function spotlightElement(page, locator) {
  await smoothScrollTo(page, locator, 450);
  const box = await locator.boundingBox();
  if (box) {
    await page.evaluate((rect) => window.__showSpotlight?.(rect), box);
  }
}

export async function clearSpotlight(page) {
  await page.evaluate(() => window.__hideSpotlight?.());
}

export async function smoothScrollTo(page, locator, pauseAfterMs = 600) {
  await locator.waitFor({ state: "visible", timeout: 15000 });
  await locator.evaluate((el) => {
    el.scrollIntoView({ behavior: "smooth", block: "center" });
  });
  await pause(pauseAfterMs);
}

export async function glideCursorTo(page, targetX, targetY, steps = 14) {
  const from = page.__lastCursor || { x: 640, y: 360 };
  for (let i = 1; i <= steps; i++) {
    const t = i / steps;
    const ease = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
    const x = from.x + (targetX - from.x) * ease;
    const y = from.y + (targetY - from.y) * ease;
    await page.mouse.move(x, y);
    await page.evaluate(({ cx, cy }) => window.__setCursorPos?.(cx, cy), { cx: x, cy: y });
    await pause(16);
  }
  page.__lastCursor = { x: targetX, y: targetY };
}

export async function tapWithHighlight(page, locator, pauseAfterMs = 900) {
  await smoothScrollTo(page, locator, 450);
  const box = await locator.boundingBox();
  if (box) {
    const cx = box.x + box.width / 2;
    const cy = box.y + box.height / 2;
    await glideCursorTo(page, cx, cy, 14);
    await page.evaluate(({ x, y }) => window.__showTapHighlight?.(x, y), { x: cx, y: cy });
    await pause(160);
  }
  await locator.click();
  await pause(pauseAfterMs);
}

export async function typeSlowly(page, locator, text, delayMs = 30, pauseAfterMs = 700) {
  await tapWithHighlight(page, locator, 200);
  await locator.fill("");
  await locator.pressSequentially(text, { delay: delayMs });
  await pause(pauseAfterMs);
}

export async function navigateFromSidebar(page, groupTitle, itemLabel) {
  const sidebar = page.locator("aside:visible").first();
  await sidebar.waitFor({ state: "visible", timeout: 15000 });

  const itemBtn = sidebar
    .locator(`button[title="${itemLabel}"], button:has-text("${itemLabel}"), a:has-text("${itemLabel}")`)
    .first();

  const isItemVisible = await itemBtn.isVisible().catch(() => false);
  if (!isItemVisible) {
    const groupBtn = sidebar.locator(`button:has-text("${groupTitle}")`).first();
    await tapWithHighlight(page, groupBtn, 700);
  }

  await itemBtn.waitFor({ state: "visible", timeout: 10000 });
  await tapWithHighlight(page, itemBtn, 1200);
}
