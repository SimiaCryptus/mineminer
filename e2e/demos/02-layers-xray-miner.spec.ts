import { expect, test } from "@playwright/test";
import {
  demoOrbit,
  demoPressKey,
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
    "Reading a deep three-dimensional vault takes the right lens. MineMiner gives you layer slicing, X-ray vision, and a first-person Miner view.",
  carve:
    "First, let's carve out an opening so we have floating numbers and an interior pocket to inspect.",
  layers:
    "Pressing a number key isolates a single horizontal slice, turning a 3D puzzle into a crisp 2D cross-section. Press zero to restore the full vault.",
  xray:
    "Holding Alt enables X-ray vision, fading outer stone blocks so you can read glowing numbers deep inside the rock.",
  miner:
    "Once you have tunnelled out a pocket, press V to drop into first-person Miner view and look around from inside the vault itself.",
  closing:
    "Switch seamlessly between diorama orbit and first-person exploration whenever a deduction calls for a closer look.",
} as const;

let ep: EpisodeContext | undefined;
let rawVideoPath: string | undefined;
let passed = false;

test.beforeAll(async () => {
  ep = await setupEpisode({
    slug: "02-layers-xray-miner",
    title: "Episode 2 — Layers, X-Ray & Miner View",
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

test("Episode 2: Layer isolation, X-ray mode, and first-person Miner view", async ({
  page,
}) => {
  if (!ep) throw new Error("Episode context not initialized");
  const { demo, narrator, appUrl } = ep;
  const paced = narrator.enabled;

  narrator.start();
  await installDemoCursor(page, paced);

  await showIntroSplash(page, narrator, {
    badge: "Episode 2",
    title: "Layers, X-Ray & Miner View",
    subtitle: "Inspect the vault slice by slice, see through solid stone, or walk inside.",
    commands: ["1-9 Layers", "Alt X-Ray", "V Miner View"],
  });

  await page.goto(`${appUrl}#w=6&d=6&h=4&m=10&t=cubic&seed=vault02&we=1&wc=0.5`);
  await waitForVaultReady(page);

  await narrator.say(page, NARRATION.intro);

  await narrator.speakDuring(page, NARRATION.carve, async () => {
    const zeroCell =
      (await findPickableCell(page, "safe-zero")) ??
      (await findPickableCell(page, "safe"));
    expect(zeroCell).not.toBeNull();
    await demoStrikeCell(page, zeroCell!, paced, 850);
  });
  await demo.capture(page, "carved-pocket", "An excavated pocket ready for multi-lens inspection.");

  await narrator.speakDuring(page, NARRATION.layers, async () => {
    await demoPressKey(page, "Digit2", paced, 1100);
    await demo.capture(page, "layer-2-isolated", "Layer 2 isolated with the '2' key for 2D slice reading.");
    await demoPressKey(page, "Digit3", paced, 1000);
    await demoPressKey(page, "Digit0", paced, 600);
  });

  await narrator.speakDuring(page, NARRATION.xray, async () => {
    await page.keyboard.down("Alt");
    await demoOrbit(page, 120, -25, paced);
    await demo.capture(page, "xray-active", "X-ray mode reveals interior numbers through translucent stone.");
    if (paced) await page.waitForTimeout(500);
    await page.keyboard.up("Alt");
  });

  await narrator.speakDuring(page, NARRATION.miner, async () => {
    await demoPressKey(page, "KeyV", paced, 900);
    const mode = await page.evaluate(() => (window as any).mineminer.cameraMode);
    expect(mode).toBe("miner");
    await demo.capture(page, "miner-view", "First-person Miner view standing inside the carved cavern.");
    if (paced) await page.waitForTimeout(900);
  });

  await narrator.speakDuring(page, NARRATION.closing, async () => {
    await demoPressKey(page, "KeyV", paced, 700);
    const mode = await page.evaluate(() => (window as any).mineminer.cameraMode);
    expect(mode).toBe("orbit");
  });

  await showOutroSplash(page, narrator);
});
