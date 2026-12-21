#!/usr/bin/env node
import fs from 'node:fs';
import { check } from '../src/check.mjs';
import { findCommand } from '../src/find.mjs';
import { init } from '../src/init.mjs';
import { receive } from '../src/receive.mjs';
import { c, parseArgs, resolveContext } from '../src/util.mjs';

const HELP = `design-spec-export (Design Spec Export for Figma): export Figma frames to spec.json and check your page against them

Usage:
  design-spec-export receive                     local receiver for the Figma plugin (port 4545)
  design-spec-export check <target…> [options]   compare the page with exported frames
  design-spec-export find <figma link>           print the folder of an exported frame
  design-spec-export init [--cursor] [--agents-md] [--claude-md] [--force]

<target>: a frame folder (design-specs/DEV-1/main), a task folder (all its frames) or a Figma link.

Options:
  --dir <path>        specs folder (default: design-specs, env DESIGN_SPECS_DIR)
  --base-url <url>    base for relative urls (default: http://localhost:3000, env DESIGN_BASE_URL)
  --url <path|url>    override check.json url
  --selector <css>    override check.json selector
  --threshold <0..1>  override check.json threshold
  --headed            show the browser

Exit codes: 0 match, 1 differences (or frame not exported for find), 2 error.`;

const [command, ...rest] = process.argv.slice(2);
const args = parseArgs(rest);
const ctx = resolveContext(args);

async function main() {
    switch (command) {
        case 'receive':
            receive(ctx);
            return null; // keeps running
        case 'check':
            return check(ctx, args);
        case 'find':
            return findCommand(ctx, args);
        case 'init':
            return init(ctx, args);
        case '--version':
        case '-v': {
            const pkg = JSON.parse(fs.readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
            console.log(pkg.version);
            return 0;
        }
        case undefined:
        case 'help':
        case '--help':
        case '-h':
            console.log(HELP);
            return command ? 0 : 2;
        default:
            console.error(`Unknown command: ${command}\n\n${HELP}`);
            return 2;
    }
}

main().then(
    (code) => {
        if (code !== null) process.exitCode = code;
    },
    (e) => {
        console.error(c.red(e.message));
        process.exitCode = 2;
    },
);
