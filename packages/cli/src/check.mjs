import fs from 'node:fs';
import path from 'node:path';
import { compareBlocks, compareTexts } from './compare.mjs';
import { resolveTargets } from './find.mjs';
import { collectInPage } from './page.mjs';
import { pixelDiff } from './pixels.mjs';
import { c, norm, readJson, walk } from './util.mjs';

export const DEFAULTS = {
    selector: null,
    threshold: 0.03,
    tolerance: { px: 1, pos: 2, color: 10 },
    ignore: [],
    hide: [],
    map: {},
    crop: { top: 0, bottom: 0 },
};

/** check.json merged over the defaults, then CLI flags over check.json */
export function loadConfig(dir, args = {}) {
    const checkPath = path.join(dir, 'check.json');
    const { $schema, ...fileCfg } = fs.existsSync(checkPath) ? readJson(checkPath) : {};
    const cfg = {
        ...DEFAULTS,
        ...fileCfg,
        tolerance: { ...DEFAULTS.tolerance, ...fileCfg.tolerance },
        crop: { ...DEFAULTS.crop, ...fileCfg.crop },
    };
    if (typeof args.url === 'string') cfg.url = args.url;
    if (typeof args.selector === 'string') cfg.selector = args.selector;
    if (args.threshold !== undefined) cfg.threshold = Number(args.threshold);
    return { cfg, checkPath };
}

async function checkOne(ctx, dir, args, browser, devices) {
    const spec = readJson(path.join(dir, 'spec.json'));
    const { cfg, checkPath } = loadConfig(dir, args);
    if (!cfg.url) throw new Error(`No url: set it in ${ctx.rel(checkPath)} or pass --url`);

    const scale = spec.meta.scale ?? 2;
    const width = cfg.viewport?.width ?? Math.round(spec.root.w);
    const height = cfg.viewport?.height ?? (width < 768 ? 812 : 900);
    const mobile = (cfg.device ?? (width < 768 ? 'mobile' : 'desktop')) === 'mobile';
    const url = /^https?:/.test(cfg.url) ? cfg.url : ctx.baseUrl + cfg.url;

    const context = await browser.newContext({
        viewport: { width, height },
        deviceScaleFactor: scale,
        isMobile: mobile,
        hasTouch: mobile,
        userAgent: mobile ? devices['Pixel 7'].userAgent : devices['Desktop Chrome'].userAgent,
        ignoreHTTPSErrors: true,
        storageState: cfg.storageState ? path.resolve(ctx.cwd, cfg.storageState) : undefined,
    });
    const page = await context.newPage();
    await page.goto(url, { waitUntil: 'networkidle', timeout: 60_000 }).catch(() => page.waitForLoadState('load'));
    if (cfg.waitFor) await page.waitForSelector(cfg.waitFor, { timeout: 15_000 });
    await page.addStyleTag({
        content: [
            '*,*::before,*::after{animation:none!important;transition:none!important;caret-color:transparent!important}',
            // nextjs-portal: the Next.js dev build indicator
            ...['nextjs-portal', ...cfg.hide].map((s) => `${s}{visibility:hidden!important}`),
        ].join('\n'),
    });
    await page.evaluate(() => document.fonts.ready);
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.waitForTimeout(300);

    const outDir = path.join(dir, '.check');
    fs.mkdirSync(outDir, { recursive: true });

    const frameH = spec.root.h - (cfg.crop.top ?? 0) - (cfg.crop.bottom ?? 0);
    let shot;
    if (cfg.selector) {
        shot = await page.locator(cfg.selector).first().screenshot();
    } else {
        const docH = await page.evaluate(() => document.documentElement.scrollHeight);
        shot = await page.screenshot({ fullPage: true, clip: { x: 0, y: 0, width, height: Math.min(frameH, docH) } });
    }

    const data = await page.evaluate(collectInPage, { selector: cfg.selector, mapSelectors: cfg.map });
    await context.close();
    if (data.error) throw new Error(data.error);

    // Design coordinates start at the top of the frame; shift them when the top is cropped
    if (cfg.crop.top) {
        walk(spec.root, [], (n) => {
            if (typeof n.y === 'number') n.y -= cfg.crop.top;
        });
    }

    const pixels = pixelDiff(path.join(dir, `reference@${scale}x.png`), shot, outDir, cfg, scale);
    const texts = compareTexts(spec, data.texts, cfg);
    const blocks = compareBlocks(spec, data.blocks, cfg);

    // ─── report
    const name = ctx.rel(dir);
    console.log('\n' + c.bold(name), c.dim(`${url}  ${width}×${height} @${scale}x ${mobile ? 'mobile' : 'desktop'}`));
    if (spec.meta.url) console.log(c.dim(`design: ${spec.meta.url}  (exported ${spec.meta.exportedAt.slice(0, 10)})`));

    const pxFail = pixels.ratio > cfg.threshold;
    const pct = (pixels.ratio * 100).toFixed(2);
    console.log(
        `Pixels: ${pxFail ? c.red(pct + '%') : c.green(pct + '%')} differ (threshold ${(cfg.threshold * 100).toFixed(1)}%)  → ${ctx.rel(path.join(outDir, 'compare.png'))}`,
    );
    if (pixels.reference.w !== pixels.actual.w || pixels.reference.h !== pixels.actual.h) {
        console.log(
            c.yellow(`Size: design ${pixels.reference.w}×${pixels.reference.h}, page ${pixels.actual.w}×${pixels.actual.h}`),
        );
    }

    const found = texts.filter((t) => !t.missing);
    const bad = found.filter((t) => t.issues.length);
    console.log(`Texts: found ${found.length}/${texts.length}, with differences ${bad.length ? c.red(bad.length) : c.green(0)}`);
    for (const t of bad) {
        console.log(`  ${c.red('✗')} "${norm(t.node.text).slice(0, 50)}" ${c.dim(t.dom)}`);
        for (const i of t.issues) console.log(`      ${i}`);
    }
    for (const t of texts.filter((x) => x.missing)) {
        console.log(`  ${c.yellow('?')} not on the page: "${norm(t.node.text).slice(0, 60)}" ${c.dim(t.node.name)}`);
    }

    const badBlocks = blocks.filter((b) => b.issues.length);
    if (blocks.length) {
        console.log(`Blocks: ${blocks.length}, with differences ${badBlocks.length ? c.red(badBlocks.length) : c.green(0)}`);
        for (const b of badBlocks) {
            console.log(`  ${c.red('✗')} ${b.key}`);
            for (const i of b.issues) console.log(`      ${i}`);
        }
    }

    const ok = !pxFail && !bad.length && !badBlocks.length;
    console.log(ok ? c.green('Result: OK') : c.red('Result: differences found'));

    const report = {
        spec: name,
        url,
        viewport: { width, height, scale, mobile },
        ok,
        pixels,
        texts: texts.map((t) =>
            t.missing
                ? { text: norm(t.node.text), layer: t.node.name, missing: true }
                : { text: norm(t.node.text), layer: t.node.name, dom: t.dom, issues: t.issues },
        ),
        blocks: blocks.map((b) => ({ key: b.key, issues: b.issues })),
        checkedAt: new Date().toISOString(),
    };
    fs.writeFileSync(path.join(outDir, 'report.json'), JSON.stringify(report, null, 2) + '\n');
    return ok;
}

async function launchBrowser(chromium, headed) {
    try {
        return await chromium.launch({ headless: !headed });
    } catch (e) {
        if (/Executable doesn't exist|playwright install/i.test(e.message)) {
            throw new Error('Chromium for Playwright is not installed. Run: npx playwright install chromium');
        }
        throw e;
    }
}

/** `check <targets…>`: returns the exit code (0 match, 1 differences) */
export async function check(ctx, args) {
    if (!args._.length) throw new Error('Usage: design-spec-export check <design-specs/task[/frame] | Figma link> [--url /path]');
    const dirs = args._.flatMap((t) => resolveTargets(ctx, t));
    if (!dirs.length) throw new Error('No spec.json found');
    const { chromium, devices } = await import('playwright');
    const browser = await launchBrowser(chromium, args.headed);
    let allOk = true;
    try {
        for (const dir of dirs) {
            try {
                allOk = (await checkOne(ctx, dir, args, browser, devices)) && allOk;
            } catch (e) {
                allOk = false;
                console.error(c.red(`\n${ctx.rel(dir)}: ${e.message}`));
            }
        }
    } finally {
        await browser.close();
    }
    return allOk ? 0 : 1;
}
