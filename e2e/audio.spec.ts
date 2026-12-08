import { existsSync, readFileSync, statSync } from "node:fs";
import http from "node:http";
import path from "node:path";
import { test, expect, type Page } from "@playwright/test";

const REPO_ROOT = path.resolve(import.meta.dirname, "..");
const E2E_ROOT = import.meta.dirname;
const THREE_DIR = path.join(E2E_ROOT, "node_modules", "three");

const MIME_TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".mjs": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".tartlet": "text/plain; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".ico": "image/x-icon",
};

async function startLocalServer(): Promise<{ url: string; stop: () => Promise<void> }> {
  const hasLocalThree = existsSync(path.join(THREE_DIR, "build", "three.module.js"));

  const server = http.createServer((req, res) => {
    const rawUrl = req.url ?? "/";
    const pathname = decodeURIComponent(rawUrl.split("?")[0] || "/");

    let filePath: string;
    if (hasLocalThree && pathname.startsWith("/__vendor/three/")) {
      const rel = pathname.slice("/__vendor/three/".length);
      filePath = path.resolve(THREE_DIR, rel);
      if (!filePath.startsWith(THREE_DIR)) {
        res.writeHead(403);
        res.end("Forbidden");
        return;
      }
    } else {
      const rel = pathname === "/" ? "index.html" : pathname.replace(/^\/+/, "");
      filePath = path.resolve(REPO_ROOT, rel);
      if (!filePath.startsWith(REPO_ROOT)) {
        res.writeHead(403);
        res.end("Forbidden");
        return;
      }
    }

    if (!existsSync(filePath) || statSync(filePath).isDirectory()) {
      res.writeHead(404);
      res.end("Not found");
      return;
    }

    const ext = path.extname(filePath).toLowerCase();
    const contentType = MIME_TYPES[ext] ?? "application/octet-stream";

    if (hasLocalThree && filePath === path.join(REPO_ROOT, "index.html")) {
      const html = readFileSync(filePath, "utf8").replaceAll(
        "https://cdn.jsdelivr.net/npm/three@0.160.0/",
        "/__vendor/three/",
      );
      res.writeHead(200, { "Content-Type": contentType, "Cache-Control": "no-store" });
      res.end(html);
      return;
    }

    res.writeHead(200, { "Content-Type": contentType, "Cache-Control": "no-store" });
    res.end(readFileSync(filePath));
  });

  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", () => resolve()));
  const addr = server.address();
  const port = typeof addr === "object" && addr ? addr.port : 0;
  return {
    url: `http://127.0.0.1:${port}`,
    stop: () => new Promise<void>((resolve) => server.close(() => resolve())),
  };
}

function attachAudioErrorTrackers(page: Page) {
  const pageErrors: string[] = [];
  const consoleErrors: string[] = [];
  const failedResponses: string[] = [];
  page.on("pageerror", (err) => pageErrors.push(err.message));
  page.on("console", (msg) => {
    const text = msg.text();
    if (msg.type() === "error") {
      consoleErrors.push(text);
    } else if (msg.type() === "warning" && text.includes("Tartlet worker unavailable")) {
      consoleErrors.push(text);
    }
  });
  page.on("response", (res) => {
    if (res.status() >= 400 && !res.url().endsWith("/favicon.ico")) {
      failedResponses.push(`${res.status()} ${res.url()}`);
    }
  });
  return { pageErrors, consoleErrors, failedResponses };
}

test.describe("Tartlet audio integration", () => {
  let server: { url: string; stop: () => Promise<void> };

  test.beforeAll(async () => {
    server = await startLocalServer();
  });

  test.afterAll(async () => {
    await server.stop();
  });

  test("soundtrack loads cleanly, Synth drawer, ThemeCAD bridge, and Mute toggle work", async ({
    page,
  }) => {
    const { pageErrors, consoleErrors, failedResponses } = attachAudioErrorTrackers(page);
    await page.goto(server.url);
    await page.waitForFunction(() => Boolean((window as any).mineminer?.audio));

    // User gesture unlocks Web Audio and starts soundtrack
    await page.locator("#scene").click({ position: { x: 400, y: 400 } });

    // Open Synth drawer and verify <tartlet-player>
    await page.locator("#btn-audio-drawer").click();
    await expect(page.locator("#audio-drawer")).toBeVisible();
    await expect(page.locator("#soundtrack-player")).toBeVisible();

    await page.waitForFunction(() => {
      const p = document.getElementById("soundtrack-player") as any;
      return p && typeof p.source === "string" && p.source.includes("setcpm");
    });

    const diagErrors = await page.evaluate(() => {
      const p = document.getElementById("soundtrack-player") as any;
      return (p.diagnostics || []).filter((d: any) => d.severity === "error");
    });
    expect(diagErrors).toEqual([]);

    // Verify ThemeCAD --tt-* bridge resolves non-empty values
    const ttVars = await page.evaluate(() => {
      const p = document.getElementById("soundtrack-player")!;
      const cs = getComputedStyle(p);
      return {
        accent: cs.getPropertyValue("--tt-accent").trim(),
        bg: cs.getPropertyValue("--tt-bg").trim(),
        fg: cs.getPropertyValue("--tt-fg").trim(),
        border: cs.getPropertyValue("--tt-border").trim(),
      };
    });
    expect(ttVars.accent).not.toBe("");
    expect(ttVars.bg).not.toBe("");
    expect(ttVars.fg).not.toBe("");
    expect(ttVars.border).not.toBe("");

    // Toggle Mute off and back on
    await page.locator("#btn-mute").click();
    await expect(page.locator("#btn-mute")).toHaveText("Sound: Off");
    await expect(page.locator("#btn-mute")).toHaveAttribute("aria-pressed", "true");

    await page.locator("#btn-mute").click();
    await expect(page.locator("#btn-mute")).toHaveText("Sound: On");
    await expect(page.locator("#btn-mute")).toHaveAttribute("aria-pressed", "false");

    // Close Synth drawer
    await page.locator("#btn-audio-drawer").click();
    await expect(page.locator("#audio-drawer")).toBeHidden();

    expect(pageErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
    expect(failedResponses).toEqual([]);
  });

  test("AudioManager batches steady-state params and SfxEngine handles bursts cleanly", async ({
    page,
  }) => {
    const { pageErrors, consoleErrors, failedResponses } = attachAudioErrorTrackers(page);
    await page.goto(server.url);
    await page.waitForFunction(() => Boolean((window as any).mineminer?.audio));

    await page.locator("#scene").click({ position: { x: 400, y: 400 } });

    await page.waitForFunction(() => {
      const p = document.getElementById("soundtrack-player") as any;
      return p && p.playing;
    });

    const report = await page.evaluate(() => {
      const { audio } = (window as any).mineminer;
      const before = audio.paramFlushCount;
      for (let i = 0; i < 12; i++) {
        audio.update(0.016, { progress: 0, momentum: 0, danger: 0, xray: false });
      }
      const steadyFlushes = audio.paramFlushCount - before;

      // Escalate telemetry (deep progress, high danger, x-ray + quantum collapse pulse)
      for (let i = 0; i < 10; i++) {
        audio.update(0.06, {
          progress: 0.85,
          momentum: 1.2,
          danger: 0.85,
          xray: true,
          quantumPulse: 0.9,
        });
      }
      const highParams = audio.getLastParams();

      // Smoke-test rapid SFX bursts & all MineMiner stingers (cooldown + voice cap must not throw)
      for (let i = 0; i < 16; i++) {
        audio.sfx.crunch({ xNorm: i / 15, combo: i + 1 });
        audio.sfx.clink(i % 2 === 0, { xNorm: i / 15 });
      }
      audio.sfx.cascade(6);
      audio.sfx.defuse();
      audio.sfx.misfire();
      audio.sfx.collapse();
      audio.sfx.boom();
      audio.sfx.win();
      audio.sfx.playUiClick();

      return { steadyFlushes, highParams };
    });

    expect(report.steadyFlushes).toBeLessThanOrEqual(2);
    expect(report.highParams.cutoff).toBeGreaterThan(2200);
    expect(report.highParams.energy).toBeGreaterThan(0.6);
    expect(report.highParams.space).toBeGreaterThan(0.5);
    expect(report.highParams.tension).toBeGreaterThan(0.5);

    expect(pageErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
    expect(failedResponses).toEqual([]);
  });
});
