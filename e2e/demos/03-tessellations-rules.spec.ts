import { expect, test } from "@playwright/test";
import {
  demoClick,
  demoOrbit,
  demoSelect,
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
    "MineMiner vaults are not limited to cubes. Open the settings panel to reshape the geometry, tune neighbour weights, and configure Quantum Grace.",
  hexSwitch:
    "Switch the cell shape to hexagonal prisms for a twenty-neighbour honeycomb lattice, then dig a fresh vault.",
  hexPlay:
    "Every strike and cascade adapts to the new tessellation, with edge and corner weights configurable as one, one-half, or ignored.",
  quantum:
    "With Quantum Grace enabled, ambiguous coin-flip guesses collapse into a consistent world instead of punishing you with pure luck.",
  bccPreview:
    "You can also tile the vault with rhombic dodecahedra or truncated octahedra for fourteen-neighbour polyhedral puzzles.",
  closing:
    "Mix any geometry, size, mine density, and collapse budget to craft your own custom challenge.",
} as const;

let ep: EpisodeContext | undefined;
let rawVideoPath: string | undefined;
let passed = false;

test.beforeAll(async () => {
  ep = await setupEpisode({
    slug: "03-tessellations-rules",
    title: "Episode 3 — Tessellations, Weights & Quantum Grace",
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

test("Episode 3: Hexagonal prisms, truncated octahedra, and rules", async ({
  page,
}) => {
  if (!ep) throw new Error("Episode context not initialized");
  const { demo, narrator, appUrl } = ep;
  const paced = narrator.enabled;

  narrator.start();
  await installDemoCursor(page, paced);

  await showIntroSplash(page, narrator, {
    badge: "Episode 3",
    title: "Tessellations & Quantum Grace",
    subtitle: "Tile vaults with hex prisms or polyhedra, tune neighbour weights, and eliminate coin flips.",
    commands: ["Hex Prisms", "Truncated Octahedra", "Quantum Ψ"],
  });

  await page.goto(`${appUrl}#w=5&d=5&h=4&m=8&t=cubic&seed=geo01&we=1&wc=0.5`);
  await waitForVaultReady(page);

  await narrator.speakDuring(page, NARRATION.intro, async () => {
    await demoClick(page, page.locator(".btn.gear"), paced, 500);
    await expect(page.locator("form.settings")).toBeVisible();
  });
  await demo.capture(page, "settings-panel", "The Vault & Settings panel with tessellation, weights, and Quantum lives.");

  await narrator.speakDuring(page, NARRATION.hexSwitch, async () => {
    await demoSelect(page, page.locator('select[name="tessellation"]'), "hex", paced, 500);
    await demoClick(page, page.locator('button[data-act="resume"]'), paced, 600);
    await expect(page.locator(".overlay")).toHaveClass(/hidden/);
  });
  await demo.capture(page, "hex-vault", "A 3D vault tiled with hexagonal prisms (20 neighbours).");

  await narrator.speakDuring(page, NARRATION.hexPlay, async () => {
    const cell =
      (await findPickableCell(page, "safe-zero")) ??
      (await findPickableCell(page, "safe"));
    expect(cell).not.toBeNull();
    await demoStrikeCell(page, cell!, paced, 750);
    await demoOrbit(page, -150, -30, paced);
  });
  await demo.capture(page, "hex-carved", "Carving into a hexagonal prism vault reveals floating counts.");

  await narrator.say(page, NARRATION.quantum);

  await narrator.speakDuring(page, NARRATION.bccPreview, async () => {
    await demoClick(page, page.locator(".btn.gear"), paced, 400);
    await demoSelect(page, page.locator('select[name="tessellation"]'), "bcc", paced, 500);
    await demoClick(page, page.locator('button[data-act="resume"]'), paced, 600);
    await demoOrbit(page, 140, -25, paced);
  });
  await demo.capture(page, "bcc-vault", "Truncated octahedra tiling — 14 face- and edge-sharing neighbours.");

  await narrator.say(page, NARRATION.closing);
  await showOutroSplash(page, narrator);
});
