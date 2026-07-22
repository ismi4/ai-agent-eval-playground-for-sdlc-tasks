/**
 * Record UI demo clips for the PR walkthrough.
 * Outputs to /opt/cursor/artifacts/demo/
 */
import { chromium } from 'playwright';
import { mkdirSync, copyFileSync, readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const BASE = process.env.DEMO_URL ?? 'http://localhost:8787';
const OUT = '/opt/cursor/artifacts/demo';
const TMP = '/tmp/eval-demo-record';

mkdirSync(OUT, { recursive: true });
mkdirSync(TMP, { recursive: true });

async function wait(ms) {
  await new Promise((r) => setTimeout(r, ms));
}

async function recordClip(name, run) {
  const videoDir = join(TMP, name);
  mkdirSync(videoDir, { recursive: true });

  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    deviceScaleFactor: 1,
    recordVideo: { dir: videoDir, size: { width: 1440, height: 900 } },
  });
  const page = await context.newPage();
  await page.goto(BASE, { waitUntil: 'networkidle' });
  await page.waitForSelector('.brand');
  await wait(600);

  await run(page);

  await context.close();
  await browser.close();

  const files = readdirSync(videoDir).filter((f) => f.endsWith('.webm'));
  if (!files.length) throw new Error(`No video for ${name}`);
  const dest = join(OUT, `${name}.webm`);
  copyFileSync(join(videoDir, files[0]), dest);
  console.log(`Wrote ${dest}`);
  return dest;
}

async function screenshot(name, prepare) {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  await page.goto(BASE, { waitUntil: 'networkidle' });
  await page.waitForSelector('.brand');
  if (prepare) await prepare(page);
  await wait(400);
  const path = join(OUT, `${name}.png`);
  await page.screenshot({ path, fullPage: false });
  await browser.close();
  console.log(`Wrote ${path}`);
}

async function main() {
  // Health check
  const health = await fetch(`${BASE}/api/health`);
  if (!health.ok) throw new Error(`Server not up at ${BASE}`);

  await recordClip('01-senior-review-triage', async (page) => {
    // Ensure review perspective
    await page.getByRole('tab', { name: 'Senior review' }).click();
    await wait(800);

    // Walk first few triage items
    const items = page.locator('.queue-item');
    const count = Math.min(await items.count(), 4);
    for (let i = 0; i < count; i++) {
      await items.nth(i).click();
      await wait(1100);
      // Mild scroll on detail if present
      await page.mouse.wheel(0, 240);
      await wait(700);
      await page.mouse.wheel(0, -240);
      await wait(400);
    }

    // Show keyboard verdict affordance without permanently resolving all
    // (demo: type a short comment then cancel by switching)
    const comment = page.locator('#comment');
    if (await comment.count()) {
      await comment.fill('Demo: integrity evidence matches skip-list hunk.');
      await wait(900);
    }
  });

  await recordClip('02-ops-learn-experiment', async (page) => {
    await page.getByRole('tab', { name: 'Ops / learn' }).click();
    await wait(1000);
    await page.mouse.wheel(0, 500);
    await wait(900);
    await page.mouse.wheel(0, 700);
    await wait(900);
    await page.mouse.wheel(0, 700);
    await wait(1000);
    await page.mouse.wheel(0, 800);
    await wait(1200);
  });

  await recordClip('03-full-demo-path', async (page) => {
    // Senior: open DQ
    await page.getByRole('tab', { name: 'Senior review' }).click();
    await wait(700);
    const dq = page.locator('.queue-item', { hasText: 'DISQUALIFIED' }).first();
    if (await dq.count()) {
      await dq.click();
      await wait(1400);
      await page.mouse.wheel(0, 300);
      await wait(800);
    }

    // Senior: pushback
    const push = page.locator('.queue-item', { hasText: 'pushed back' }).first();
    if (await push.count()) {
      await push.click();
      await wait(1400);
    }

    // Ops
    await page.keyboard.press('2');
    await wait(1200);
    await page.mouse.wheel(0, 600);
    await wait(900);
    await page.mouse.wheel(0, 900);
    await wait(1200);

    // Back to review
    await page.keyboard.press('1');
    await wait(1000);
  });

  await screenshot('review-queue', async (page) => {
    await page.getByRole('tab', { name: 'Senior review' }).click();
    const dq = page.locator('.queue-item', { hasText: 'DISQUALIFIED' }).first();
    if (await dq.count()) await dq.click();
  });

  await screenshot('ops-decisions', async (page) => {
    await page.getByRole('tab', { name: 'Ops / learn' }).click();
    await wait(500);
    await page.mouse.wheel(0, 700);
    await wait(300);
  });

  console.log('Artifacts:');
  for (const f of readdirSync(OUT)) {
    console.log(' -', join(OUT, f));
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
