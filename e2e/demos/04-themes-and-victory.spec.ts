import { expect, test } from "@playwright/test";
import {
  demoClick,
  demoOrbit,
  demoStrikeCell,
  findPickableCell,
  installDemoCursor,
  setupEpisode,
  showIntroSplash,
  showOutroSplash,
  waitForVaultReady,
  type EpisodeContext,
} from "../fixtures/demoHarness";

const NARRATION = {
  intro:
    "MineMiner includes thirty-five constraint-solved colour themes that repaint the entire interface, fog, vault steel, and lighting in one click.",
  themes:
    "Click the palette button or press T to step through strands from Cyberdeck phosphor green to Ukiyo-e indigo and sunlit Sakura.",
  clearVault:
    "Now let's clear this compact vault. Each safe strike chips away the remaining blocks until only the mines are left.",
  victory:
    "Vault cleared! The summary card tracks your stars, elapsed time, quantum collapses, largest cascade, and a shareable seed link.",
  closing:
    "Thanks for watching the MineMiner demo series. Open a vault in your browser and start digging.",
} as const;

let ep: EpisodeContext | undefined;
let rawVideoPath: string | undefined;
let passed = false;

test.beforeAll(async () => {
  ep = await setupEpisode({
    slug: "04-themes-and-victory",
    title: "Episode 4 — Themes & Clearing a Vault",
    narrationLines: Object.values(NARRATION),
  });
});

test.beforeEach(({}, testInfo) => {
  ep?.demo.startSection(testInfo.title);
});

test.afterEach(async ({ page }, testInfo) => {
  const video = page.video();
  if (video) {
    rawVideoPath = await video.path();
  }
  passed = testInfo.status === "passed";
  ep?.demo.endSection(passed ? "passed" : "failed", testInfo.duration);
});

test.afterAll(async () => {
  await ep?.stopAll(passed, rawVideoPath);
});

test("Episode 4: Live theme switching and clearing a vault to victory", async ({
  page,
}) => {
  if (!ep) throw new Error("Episode context not initialized");
  const { demo, narrator, appUrl } = ep;
  const paced = narrator.enabled;

  narrator.start();
  await installDemoCursor(page, paced);

  await showIntroSplash(page, narrator, {
    badge: "Episode 4",
    title: "Themes & Clearing a Vault",
    subtitle: "Repaint the 3D scene with 35 ThemeCAD palettes and finish a complete vault run.",
    commands: ["T Cycle Theme", "Clear Vault", "Share Seed"],
  });

  // Compact 3x3x2 vault with 2 mines for a crisp, fast-to-clear demonstration
  await page.goto(`${appUrl}#w=3&d=3&h=2&m=2&t=cubic&seed=win01&we=1&wc=0.5`);
  await waitForVaultReady(page);

  await narrator.say(page, NARRATION.intro);

  await narrator.speakDuring(page, NARRATION.themes, async () => {
    // Click the HUD palette button to show live cycling, then spotlight specific themes
    await demoClick(page, page.locator(".btn.theme"), paced, 450);
    await page.evaluate(() => (window as any).mineminer.setTheme("cyberdeck"));
    if (paced) await page.waitForTimeout(850);
    await demo.capture(page, "theme-cyberdeck", "Cyberdeck theme — phosphor green vault and HUD.");

    await page.evaluate(() => (window as any).mineminer.setTheme("sakura"));
    if (paced) await page.waitForTimeout(850);
    await demo.capture(page, "theme-sakura", "Sakura theme — light washi paper and plum palette.");

    await page.evaluate(() => (window as any).mineminer.setTheme("ironforge"));
    if (paced) await page.waitForTimeout(750);
  });

  await narrator.speakDuring(page, NARRATION.clearVault, async () => {
    // Strike visible safe cells until the vault is cleared (with orbit if needed)
    for (let step = 0; step < 24; step++) {
      const status = await page.evaluate(() => (window as any).mineminer.board.status);
      if (status === "won" || status === "lost") break;

      let target =
        (await findPickableCell(page, "safe-zero")) ??
        (await findPickableCell(page, "safe"));
      if (!target) {
        await demoOrbit(page, 180, -30, paced);
        target = await findPickableCell(page, "safe");
      }
      if (!target) {
        // Fallback: strike remaining safe cell directly if occluded from both angles
        await page.evaluate(() => {
          const app = (window as any).mineminer;
          const { grid, board } = app;
          for (let i = 0; i < grid.cellCount; i++) {
            if (grid.state[i] === 0 && grid.content[i] === 0) {
              board.strike(i);
              break;
            }
          }
        });
      } else {
        await demoStrikeCell(page, target, paced, 380);
      }
    }
    await expect(page.locator(".overlay .end.won")).toBeVisible({ timeout: 10000 });
  });
  await demo.capture(page, "vault-cleared", "Victory overlay with star rating, timing, collapses, and seed.");

  await narrator.say(page, NARRATION.victory);
  await narrator.say(page, NARRATION.closing);

  await showOutroSplash(page, narrator);
});
