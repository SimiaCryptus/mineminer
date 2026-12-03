import { existsSync, readFileSync, statSync } from "node:fs";
import http from "node:http";
import path from "node:path";
import type { Page } from "@playwright/test";
import { DemoReport } from "../demoReport";
import { DemoNarrator } from "../narrator";
import { createSplashHelpers } from "./splash";
import { demoClick, demoSelect, demoType, installDemoCursor } from "./uiMotion";

export { demoClick, demoSelect, demoType, installDemoCursor };

const PROJECT_NAME = "MineMiner";
const REPO_ROOT = path.resolve(import.meta.dirname, "..", "..");
const E2E_ROOT = path.resolve(import.meta.dirname, "..");
const THREE_DIR = path.join(E2E_ROOT, "node_modules", "three");

export const DEMO_ROOT = path.join(REPO_ROOT, "demo");
export const SERIES_DIR = path.join(DEMO_ROOT, "series");
const TOKENS_CSS_PATH = path.join(REPO_ROOT, "styles", "themes.css");

const splash = createSplashHelpers({
  brandLabel: "MineMiner · 3D Minesweeper",
  repoUrl: "https://games.cognotik.com/games/mineminer/index.html",
  installCmd: "npm run dev",
  tokensCssPath: TOKENS_CSS_PATH,
});

export const { showIntroSplash, showOutroSplash } = splash;

const MIME_TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".mjs": "application/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".ico": "image/x-icon",
  ".woff2": "font/woff2",
};

interface LocalServer {
  url: string;
  stop: () => Promise<void>;
}

async function startMineMinerServer(): Promise<LocalServer> {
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
      res.writeHead(200, {
        "Content-Type": contentType,
        "Cache-Control": "no-store",
      });
      res.end(html);
      return;
    }

    res.writeHead(200, {
      "Content-Type": contentType,
      "Cache-Control": "no-store",
    });
    res.end(readFileSync(filePath));
  });

  await new Promise<void>((resolve) => {
    server.listen(0, "127.0.0.1", () => resolve());
  });
  const addr = server.address();
  if (!addr || typeof addr === "string") {
    throw new Error("Failed to bind local MineMiner server");
  }
  const url = `http://127.0.0.1:${addr.port}/`;
  return {
    url,
    stop: () =>
      new Promise<void>((resolve, reject) => {
        server.close((err) => (err ? reject(err) : resolve()));
      }),
  };
}

export interface EpisodeContext {
  slug: string;
  title: string;
  appUrl: string;
  demo: DemoReport;
  narrator: DemoNarrator;
  stopAll: (passed: boolean, rawVideoPath?: string) => Promise<void>;
}

export async function setupEpisode(options: {
  slug: string;
  title: string;
  narrationLines: readonly string[];
}): Promise<EpisodeContext> {
  const episodeDir = path.join(SERIES_DIR, options.slug);
  const demo = new DemoReport({
    demoDir: episodeDir,
    demoRoot: DEMO_ROOT,
    title: options.title,
    projectName: PROJECT_NAME,
    tokensCssPath: TOKENS_CSS_PATH,
  });
  const narrator = new DemoNarrator();

  demo.init();
  await narrator.prerender(options.narrationLines);

  if (process.env.DEMO_THEME?.trim()) {
    demo.setTheme(process.env.DEMO_THEME.trim());
  } else {
    demo.setTheme("dark");
  }

  const server = await startMineMinerServer();

  return {
    slug: options.slug,
    title: options.title,
    appUrl: server.url,
    demo,
    narrator,
    stopAll: async (passed: boolean, rawVideoPath?: string) => {
      try {
        if (passed && narrator.enabled && rawVideoPath) {
          const composed = narrator.composeVideo(
            rawVideoPath,
            demo.demoDir,
            "video",
          );
          demo.setVideo({
            videoRelPath: path.basename(composed.videoPath),
            srtRelPath: path.basename(composed.srtPath),
            vttRelPath: path.basename(composed.vttPath),
            ttsProvider: composed.provider,
            durationSec: composed.durationSec,
            cueCount: composed.cueCount,
          });
        }
      } finally {
        narrator.cleanup();
        demo.write();
        await server.stop();
      }
    },
  };
}

/** Wait until Three.js and window.mineminer have rendered the vault. */
export async function waitForVaultReady(page: Page): Promise<void> {
  await page.waitForFunction(() => {
    const app = (window as any).mineminer;
    return Boolean(app && app.grid && app.board && app.view && app.rig?.camera);
  });
  await page.evaluate(
    () =>
      new Promise<void>((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
      ),
  );
}

export interface PickableCell {
  cell: number;
  x: number;
  y: number;
}

export type CellQueryKind =
  | "safe-zero"
  | "safe-numbered"
  | "safe"
  | "mine"
  | "marked";

/**
 * Finds a solid cell on the current vault that is directly visible to the
 * camera and raycast-pickable at its projected screen coordinates.
 */
export async function findPickableCell(
  page: Page,
  kind: CellQueryKind,
): Promise<PickableCell | null> {
  return page.evaluate((targetKind) => {
    const app = (window as any).mineminer;
    if (!app?.grid || !app?.rig?.camera) return null;
    const { grid, rig, canvas } = app;
    const camera = rig.camera;
    camera.updateMatrixWorld(true);
    const rect = canvas.getBoundingClientRect();

    // Grid state constants from Grid.js: INTACT=0, MARKED=1, MINED=2
    // Content constants: EMPTY=0, MINE=1
    const candidates: Array<{ cell: number; x: number; y: number; dist: number }> = [];
    const tmp = camera.position.clone();
    const out = { x: 0, y: 0, z: 0 };

    for (let i = 0; i < grid.cellCount; i++) {
      if (app.layerFocus >= 0 && grid.y(i) !== app.layerFocus) continue;
      const state = grid.state[i];
      const content = grid.content[i];
      const count = grid.counts[i];

      if (targetKind === "marked") {
        if (state !== 1) continue;
      } else {
        if (state !== 0) continue; // INTACT only
        if (targetKind === "safe-zero" && (content !== 0 || count !== 0)) continue;
        if (targetKind === "safe-numbered" && (content !== 0 || count <= 0)) continue;
        if (targetKind === "safe" && content !== 0) continue;
        if (targetKind === "mine" && content !== 1) continue;
      }

      grid.centreOf(i, out);
      tmp.set(out.x, out.y, out.z);
      const dist = tmp.distanceTo(camera.position);
      tmp.project(camera);
      if (tmp.z < -1 || tmp.z > 1) continue;
      const sx = rect.left + ((tmp.x + 1) / 2) * rect.width;
      const sy = rect.top + ((-tmp.y + 1) / 2) * rect.height;
      if (sx < 80 || sx > rect.width - 80 || sy < 80 || sy > rect.height - 80) continue;

      const hit = app.pickAt(sx, sy, "solid");
      if (hit === i) {
        candidates.push({ cell: i, x: Math.round(sx), y: Math.round(sy), dist });
      }
    }

    if (candidates.length === 0) return null;
    candidates.sort((a, b) => a.dist - b.dist);
    const best = candidates[0];
    return { cell: best.cell, x: best.x, y: best.y };
  }, kind);
}

/** Moves the demo cursor smoothly to a canvas point, shows hover highlight, and clicks. */
async function moveAndClickCanvas(
  page: Page,
  x: number,
  y: number,
  button: "left" | "right",
  paced: boolean,
  postDelayMs = 450,
): Promise<void> {
  if (!paced) {
    await page.mouse.move(x, y);
    await page.mouse.click(x, y, { button });
    return;
  }

  await page.evaluate(
    ([cx, cy]) => {
      (window as any).__demoCursorMove?.(cx, cy);
    },
    [x, y],
  );
  await page.mouse.move(x, y, { steps: 10 });
  await page.waitForTimeout(320);

  await page.evaluate(
    ([cx, cy]) => {
      (window as any).__demoCursorClick?.(cx, cy);
    },
    [x, y],
  );
  await page.mouse.click(x, y, { button });
  await page.waitForTimeout(postDelayMs);
}

export async function demoStrikeCell(
  page: Page,
  target: PickableCell,
  paced: boolean,
  postDelayMs = 550,
): Promise<void> {
  await moveAndClickCanvas(page, target.x, target.y, "left", paced, postDelayMs);
}

export async function demoMarkCell(
  page: Page,
  target: PickableCell,
  paced: boolean,
  postDelayMs = 450,
): Promise<void> {
  await moveAndClickCanvas(page, target.x, target.y, "right", paced, postDelayMs);
}

/** Smoothly drags the canvas to orbit the 3D camera around the vault. */
export async function demoOrbit(
  page: Page,
  dx: number,
  dy: number,
  paced: boolean,
): Promise<void> {
  const startX = 720;
  const startY = 500;
  const steps = paced ? 24 : 4;
  await page.mouse.move(startX, startY);
  if (paced) {
    await page.evaluate(
      ([x, y]) => (window as any).__demoCursorMove?.(x, y),
      [startX, startY],
    );
    await page.waitForTimeout(180);
  }
  await page.mouse.down({ button: "left" });
  for (let i = 1; i <= steps; i++) {
    const nx = Math.round(startX + (dx * i) / steps);
    const ny = Math.round(startY + (dy * i) / steps);
    await page.mouse.move(nx, ny);
    if (paced) {
      await page.evaluate(
        ([x, y]) => (window as any).__demoCursorMove?.(x, y),
        [nx, ny],
      );
      await page.waitForTimeout(22);
    }
  }
  await page.mouse.up({ button: "left" });
  if (paced) await page.waitForTimeout(300);
}

export async function demoPressKey(
  page: Page,
  key: string,
  paced: boolean,
  postDelayMs = 450,
): Promise<void> {
  await page.keyboard.press(key);
  if (paced) await page.waitForTimeout(postDelayMs);
}
