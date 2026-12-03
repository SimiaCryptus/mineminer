import { expect, test } from "@playwright/test";
import {
  demoMarkCell,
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
    "Welcome to MineMiner — classic Minesweeper rebuilt as a three-dimensional stone vault you can orbit and carve apart.",
  orbit:
    "Drag anywhere on the canvas to spin the vault. Every block can touch up to twenty-six neighbours across three axes.",
  cascade:
    "Left-click a safe block to strike it. Empty pockets trigger a 3D cascade, leaving glowing numbers floating in the space you carved.",
  inspect:
    "Those translucent numbers stay behind as a readable hologram of your deduction from any angle.",
  markDefuse:
    "Right-click a suspected mine to mark it. Striking a marked mine defuses it safely instead of detonating.",
  closing:
    "Next up, we explore layer isolation, X-ray vision, and dropping right inside the vault in first-person Miner view.",
} as const;

let ep: EpisodeContext | undefined;
let rawVideoPath: string | undefined;
let passed = false;

test.beforeAll(async () => {
  ep = await setupEpisode({
    slug: "01-vault-basics",
    title: "Episode 1 — The 3D Vault & First Strikes",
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

test("Episode 1: Orbit, cascade strike, and mark-to-defuse", async ({ page }) => {
  if (!ep) throw new Error("Episode context not initialized");
  const { demo, narrator, appUrl } = ep;
  const paced = narrator.enabled;

  narrator.start();
  await installDemoCursor(page, paced);

  await showIntroSplash(page, narrator, {
    badge: "Episode 1",
    title: "The 3D Vault & First Strikes",
    subtitle: "Orbit a three-dimensional Minesweeper vault, trigger cascades, and defuse marked mines.",
    commands: ["LMB Strike", "RMB Mark", "Drag Orbit"],
  });

  await page.goto(`${appUrl}#w=6&d=6&h=4&m=10&t=cubic&seed=vault01&we=1&wc=0.5`);
  await waitForVaultReady(page);
  await expect(page.locator(".mines-count")).toHaveText("10");

  await narrator.say(page, NARRATION.intro);
  await demo.capture(page, "initial-vault", "A fresh 6×6×4 cubic stone vault with 10 hidden mines.");

  await narrator.speakDuring(page, NARRATION.orbit, async () => {
    await demoOrbit(page, -170, -45, paced);
  });

  await narrator.speakDuring(page, NARRATION.cascade, async () => {
    const zeroCell =
      (await findPickableCell(page, "safe-zero")) ??
      (await findPickableCell(page, "safe"));
    expect(zeroCell).not.toBeNull();
    await demoStrikeCell(page, zeroCell!, paced, 900);
  });
  await demo.capture(page, "cascade-carved", "A 3D cascade carves open a pocket and leaves glowing floating digits.");

  await narrator.speakDuring(page, NARRATION.inspect, async () => {
    await demoOrbit(page, 190, 35, paced);
  });

  await narrator.speakDuring(page, NARRATION.markDefuse, async () => {
    const mineCell = await findPickableCell(page, "mine");
    expect(mineCell).not.toBeNull();
    await demoMarkCell(page, mineCell!, paced, 700);
    await demo.capture(page, "mine-marked", "A mine block marked with a caution flag.");

    const markedCell = await findPickableCell(page, "marked");
    if (markedCell) {
      await demoStrikeCell(page, markedCell, paced, 700);
    }
  });
  await demo.capture(page, "mine-defused", "Striking the marked mine defuses it safely.");

  await narrator.say(page, NARRATION.closing);
  await showOutroSplash(page, narrator);
});
