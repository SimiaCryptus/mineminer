import path from "node:path";
import { expect, test, type Page } from "@playwright/test";
import {
  DEFAULT_CALIBRATION_TIERS,
  DemoNarrator,
  DemoReport,
  DemoTimeline,
  SKILL_PROFILES,
  buildPlaytestConfigUrl,
  createSeededRng,
  createStagnationWatchdog,
  getDifficultyMeta,
  installDemoCursor,
  summarizePlaytestTrials,
  writePlaytestArtifacts,
  type PlaytestConfigSnapshot,
  type PlaytestLiveMetrics,
  type PlaytestTrialRecord,
  type SkillProfileName,
  type TrialOutcome,
} from "@cognotik/e2e-demo-kit";
import {
  DEMO_ROOT,
  harness,
  showIntroSplash,
  showOutroSplash,
  waitForVaultReady,
} from "../fixtures/demoHarness.ts";

const PLAYTEST_DIR = path.join(DEMO_ROOT, "playtest");
const TRIALS_PER_TIER = Math.max(
  1,
  Number.parseInt(process.env.PLAYTEST_TRIALS ?? "3", 10) || 3,
);
const TIERS = (process.env.PLAYTEST_TIERS ?? DEFAULT_CALIBRATION_TIERS.join(","))
  .split(",")
  .map((s) => s.trim())
  .filter(Boolean);
const MAX_TRIAL_MS = Math.max(
  6_000,
  Number.parseInt(process.env.PLAYTEST_MAX_TRIAL_MS ?? "14000", 10) || 14_000,
);

const NARRATION = {
  intro:
    "Welcome to the MineMiner difficulty calibration report. A fair Playwright bot deduces safe cells strictly from revealed numbers, never peeking at hidden mines.",
  grade3:
    "At Grade 3, smaller vaults and lower mine density allow steady single-cell constraint deduction.",
  normal:
    "At Grade 10 Normal, denser 3D minefields require careful frontier marking and occasional calculated guesses.",
  insane:
    "At Insane difficulty, high mine density and minimal lives push constraint reasoning to the limit.",
  outro:
    "Review the win rates, clear progress, and clickable seeded vault links in the HTML report below.",
} as const;

/**
 * Fair 3D Minesweeper solver step computed strictly from visible states & revealed counts.
 * Never accesses grid.content!
 */
async function pickFairMineMinerMove(
  page: Page,
  rngSeed: number,
  mistakeRate: number,
): Promise<{ action: "strike" | "mark"; x: number; y: number; cell: number } | null> {
  return page.evaluate(
    ({ seedNum, slipRate }) => {
      const pt = (window as any).__cognotikPlaytest;
      const app = (window as any).mineminer;
      if (!pt || !app?.grid || !app?.rig?.camera) return null;

      const vis = pt.getVisibleState() as {
        w: number;
        d: number;
        h: number;
        cellCount: number;
        states: number[];
        visibleCounts: Array<number | null>;
      };
      if (!vis) return null;

      const { states, visibleCounts } = vis;
      const { grid, rig, canvas } = app;
      const neighborsOf = (i: number): number[] => {
        if (typeof grid.forEachNeighbour === "function") {
          const out: number[] = [];
          grid.forEachNeighbour(i, (n: number) => out.push(n));
          return out;
        }
        if (grid.neighbours && grid.stride) {
          const out: number[] = [];
          const base = i * grid.stride;
          for (let k = 0; k < grid.stride; k++) {
            const n = grid.neighbours[base + k];
            if (n >= 0) out.push(n);
          }
          return out;
        }
        return [];
      };

      const safeSet = new Set<number>();
      const mineSet = new Set<number>();

      // Pure visible-number constraint deduction (never reads grid.content!)
      for (let i = 0; i < vis.cellCount; i++) {
        if (states[i] !== 2) continue; // only MINED cells
        const count = visibleCounts[i];
        if (count === null || count === 0) continue;
        const nbs = neighborsOf(i);
        const intact: number[] = [];
        let marked = 0;
        for (const n of nbs) {
          if (states[n] === 1) marked++;
          else if (states[n] === 0) intact.push(n);
        }
        if (intact.length === 0) continue;
        if (marked === count) {
          for (const n of intact) safeSet.add(n);
        } else if (marked + intact.length === count) {
          for (const n of intact) mineSet.add(n);
        }
      }

      // Project candidate cells to screen coordinates via camera & verify raycast visibility
      const camera = rig.camera;
      camera.updateMatrixWorld(true);
      const rect = canvas.getBoundingClientRect();
      const tmp = camera.position.clone();
      const out = { x: 0, y: 0, z: 0 };
      const projectCell = (cell: number): { x: number; y: number } | null => {
        if (typeof grid.centreOf !== "function") return null;
        grid.centreOf(cell, out);
        tmp.set(out.x, out.y, out.z);
        tmp.project(camera);
        if (tmp.z < -1 || tmp.z > 1) return null;
        const sx = rect.left + ((tmp.x + 1) / 2) * rect.width;
        const sy = rect.top + ((-tmp.y + 1) / 2) * rect.height;
        if (sx < rect.left + 12 || sx > rect.right - 12 || sy < rect.top + 12 || sy > rect.bottom - 12) {
          return null;
        }
        if (typeof app.pickAt === "function") {
          const hit = app.pickAt(sx, sy, "solid");
          if (hit !== cell) return null;
        }
        return { x: Math.round(sx), y: Math.round(sy) };
      };

      // Deterministic hash for fair tie-breaking & human slip simulation
      let s = Math.floor(seedNum * 1e6) | 1;
      const nextRand = () => {
        s = (s * 1664525 + 1013904223) >>> 0;
        return s / 4294967296;
      };

      const wantSlip = nextRand() < slipRate;
      if (!wantSlip) {
        for (const c of safeSet) {
          const pt2 = projectCell(c);
          if (pt2) return { action: "strike" as const, x: pt2.x, y: pt2.y, cell: c };
        }
        for (const c of mineSet) {
          const pt2 = projectCell(c);
          if (pt2) return { action: "mark" as const, x: pt2.x, y: pt2.y, cell: c };
        }
      }

      // Fair frontier/blind guess among intact cells
      const intactAll: number[] = [];
      for (let i = 0; i < vis.cellCount; i++) {
        if (states[i] === 0 && !mineSet.has(i)) intactAll.push(i);
      }
      if (intactAll.length === 0) return null;
      const start = Math.floor(nextRand() * intactAll.length);
      for (let k = 0; k < intactAll.length; k++) {
        const c = intactAll[(start + k) % intactAll.length];
        const pt2 = projectCell(c);
        if (pt2) return { action: "strike" as const, x: pt2.x, y: pt2.y, cell: c };
      }
      return null;
    },
    { seedNum: rngSeed, slipRate: mistakeRate },
  );
}

async function runMineMinerTrial(
  page: Page,
  appUrl: string,
  difficultyId: string,
  seed: string,
  skill: SkillProfileName,
  options?: { maxMs?: number; captureMid?: (label: string) => Promise<void> },
): Promise<PlaytestTrialRecord> {
  const profile = SKILL_PROFILES[skill];
  const rng = createSeededRng(`${difficultyId}:${seed}:${skill}`);
  const maxMs = options?.maxMs ?? MAX_TRIAL_MS;
  const queryUrl = buildPlaytestConfigUrl(appUrl, {
    difficultyId,
    seed,
    extraParams: { autostart: 1 },
  });

  await page.goto(queryUrl, { waitUntil: "domcontentloaded" });
  await waitForVaultReady(page);
  await page.waitForTimeout(200);

  // Dismiss welcome overlay if open
  const startBtn = page.locator("button:has-text('Play'), button:has-text('Start'), .overlay-close").first();
  if (await startBtn.isVisible().catch(() => false)) {
    await startBtn.click().catch(() => {});
    await page.waitForTimeout(150);
  }

  const watchdog = createStagnationWatchdog({
    maxStagnantMs: 7_000,
    maxTotalMs: maxMs,
  });

  let outcome: TrialOutcome = "timeout";
  let capturedMid = false;
  let step = 0;

  while (true) {
    const state = await page.evaluate(() => {
      const pt = (window as any).__cognotikPlaytest;
      if (!pt) return null;
      return {
        phase: pt.getPhase() as string,
        metrics: pt.getMetrics() as PlaytestLiveMetrics,
      };
    });
    if (!state) break;
    if (state.phase === "won") {
      outcome = "won";
      break;
    }
    if (state.phase === "lost") {
      outcome = "lost";
      break;
    }

    const move = await pickFairMineMinerMove(page, rng(), profile.mistakeRate);
    if (!move) {
      outcome = "softlock";
      break;
    }

    await page.mouse.click(move.x, move.y, {
      button: move.action === "mark" ? "right" : "left",
    });
    step += 1;

    if (!capturedMid && options?.captureMid && step >= 4) {
      capturedMid = true;
      await options.captureMid(`${difficultyId} (${seed})`);
    }

    const fp = `${state.metrics.moves}:${state.metrics.score}:${state.metrics.progress}`;
    const w = watchdog.tick(fp);
    if (w !== "ok") {
      outcome = w;
      break;
    }

    await page.waitForTimeout(60);
  }

  const finalSnap = await page.evaluate(() => {
    const pt = (window as any).__cognotikPlaytest;
    return {
      cfg: pt.getConfig() as PlaytestConfigSnapshot,
      metrics: pt.getMetrics() as PlaytestLiveMetrics,
    };
  });

  return {
    gameId: "mineminer",
    difficultyId,
    difficultyRank: getDifficultyMeta(difficultyId).rank,
    levelOrMode: finalSnap.cfg.levelOrMode ?? "3d-vault",
    seed,
    skillProfile: skill,
    outcome,
    score: finalSnap.metrics.score,
    elapsedMs: Math.max(finalSnap.metrics.elapsedMs, watchdog.elapsedMs()),
    moves: finalSnap.metrics.moves ?? step,
    progress: finalSnap.metrics.progress ?? 0,
    mistakes: finalSnap.metrics.mistakes ?? 0,
    configUrl: buildPlaytestConfigUrl("../../index.html", {
      difficultyId,
      seed,
    }),
    params: finalSnap.cfg.params,
    custom: finalSnap.metrics.custom,
    timestamp: new Date().toISOString(),
  };
}

test.describe("MineMiner — Fair Playtest & Difficulty Calibration", () => {
  test("runs multi-seed 3D Minesweeper benchmark and builds narrated HTML analysis report", async ({
    page,
  }) => {
    test.setTimeout(300_000);
    const server = await (await import("@cognotik/e2e-demo-kit")).startStaticServer({
      rootDir: harness.config.repoRoot,
      ...(harness.config.server ?? {}),
    });

    const timeline = new DemoTimeline({
      slug: "playtest",
      title: "MineMiner — Difficulty Playtest & Calibration",
    });
    const report = new DemoReport({
      demoDir: PLAYTEST_DIR,
      demoRoot: DEMO_ROOT,
      slug: "playtest",
      title: "MineMiner — Difficulty Playtest & Calibration Report",
      projectName: "MineMiner",
      tokensCssPath: harness.config.tokensCssPath,
      timeline,
    });
    const narrator = new DemoNarrator({
      demoDir: PLAYTEST_DIR,
      ...(harness.config.narrator ?? {}),
    });

    report.init();
    await installDemoCursor(page);
    await narrator.prerender(Object.values(NARRATION));
    narrator.start();

    const trials: PlaytestTrialRecord[] = [];
    let passed = false;

    try {
      await showIntroSplash(page, narrator, {
        badge: "Playtest Analysis",
        title: "MineMiner",
        subtitle: "Fair 3D Constraint Deduction · Zero Hidden-Mine Peeking",
        commands: ["playtest:bench", "playtest:report"],
      });

      report.startSection("Empirical Benchmark Sweep");
      report.logNarration(NARRATION.intro);

      const showcaseTiers = new Set(["grade-3", "grade-10", "insane"]);
      for (const tier of TIERS) {
        for (let i = 0; i < TRIALS_PER_TIER; i += 1) {
          const seed = `vault-${String(i + 1).padStart(2, "0")}`;
          const isShowcase = i === 0 && showcaseTiers.has(tier);
          const rec = await runMineMinerTrial(page, server.url, tier, seed, "average", {
            captureMid: isShowcase
              ? async (label) => {
                  await report.capture(
                    page,
                    `mid-${tier}`,
                    `Fair deduction in progress at ${label}.`,
                  );
                }
              : undefined,
          });
          trials.push(rec);
        }
      }
      report.endSection("passed");

      report.startSection("Difficulty Contrast Showcase");
      for (const [tier, line] of [
        ["grade-3", NARRATION.grade3],
        ["grade-10", NARRATION.normal],
        ["insane", NARRATION.insane],
      ] as const) {
        report.logNarration(line);
        await narrator.speakDuring(page, line, async () => {
          await runMineMinerTrial(page, server.url, tier, "showcase-01", "average", {
            maxMs: narrator.enabled ? 6000 : 2500,
          });
        });
        await report.capture(
          page,
          `showcase-${tier}`,
          `Vault state at ${getDifficultyMeta(tier).label}.`,
        );
      }
      report.endSection("passed");

      const summary = summarizePlaytestTrials(trials, {
        gameId: "mineminer",
        gameTitle: "MineMiner",
        archetype: "3D Grid Logic Puzzle",
        scoringMode: "win-rate",
        notes: [
          "Fair constraint-deduction bot reads ONLY revealed counts on already-mined cells (never accesses grid.content).",
          `Tested ${TRIALS_PER_TIER} seeded vaults across ${TIERS.length} difficulty tiers.`,
        ],
      });
      writePlaytestArtifacts(PLAYTEST_DIR, trials, summary);
      report.attachPlaytestSummary(summary);

      report.startSection("Calibration Summary");
      report.logNarration(NARRATION.outro);
      await narrator.say(page, NARRATION.outro);
      await showOutroSplash(page, narrator);
      report.endSection("passed");

      expect(trials.length).toBeGreaterThan(0);
      passed = true;
    } finally {
      const video = page.video();
      await page.close().catch(() => {});
      const rawVideoPath = video ? await video.path().catch(() => undefined) : undefined;
      if (narrator.enabled && rawVideoPath) {
        const composed = narrator.composeVideo(rawVideoPath);
        if (composed) report.setVideo(composed);
      }
      report.write();
      await server.stop();
    }
  });
});
