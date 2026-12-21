import fs from 'node:fs';
import path from 'node:path';
import pixelmatch from 'pixelmatch';
import { PNG } from 'pngjs';

/** Pixel diff of the reference and the page screenshot; writes actual.png, diff.png and compare.png */
export function pixelDiff(referencePath, actualBuf, outDir, cfg, scale) {
    let ref = PNG.sync.read(fs.readFileSync(referencePath));
    const act = PNG.sync.read(actualBuf);

    const cropTop = Math.round((cfg.crop.top ?? 0) * scale);
    const cropBottom = Math.round((cfg.crop.bottom ?? 0) * scale);
    if (cropTop || cropBottom) {
        const cropped = new PNG({ width: ref.width, height: ref.height - cropTop - cropBottom });
        PNG.bitblt(ref, cropped, 0, cropTop, ref.width, cropped.height, 0, 0);
        ref = cropped;
    }

    const w = Math.max(ref.width, act.width);
    const h = Math.max(ref.height, act.height);
    const pad = (img) => {
        const out = new PNG({ width: w, height: h });
        out.data.fill(255);
        PNG.bitblt(img, out, 0, 0, img.width, img.height, 0, 0);
        return out;
    };
    const a = pad(ref);
    const b = pad(act);
    const diff = new PNG({ width: w, height: h });
    const changed = pixelmatch(a.data, b.data, diff.data, w, h, { threshold: 0.1, alpha: 0.3 });

    // Design | page | difference in one picture
    const gap = 16 * scale;
    const compare = new PNG({ width: w * 3 + gap * 2, height: h });
    compare.data.fill(255);
    PNG.bitblt(a, compare, 0, 0, w, h, 0, 0);
    PNG.bitblt(b, compare, 0, 0, w, h, w + gap, 0);
    PNG.bitblt(diff, compare, 0, 0, w, h, (w + gap) * 2, 0);

    fs.writeFileSync(path.join(outDir, 'actual.png'), actualBuf);
    fs.writeFileSync(path.join(outDir, 'diff.png'), PNG.sync.write(diff));
    fs.writeFileSync(path.join(outDir, 'compare.png'), PNG.sync.write(compare));
    return {
        ratio: changed / (w * h),
        reference: { w: ref.width / scale, h: ref.height / scale },
        actual: { w: act.width / scale, h: act.height / scale },
    };
}
