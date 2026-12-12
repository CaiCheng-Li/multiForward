/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

// Checks whether the plugin still fits the version of Discord that's live right now.
//
// MultiForward patches some of Discord's code and looks up other parts of it, and a Discord update can move or rename
// any of those. This opens Discord's login page in Chrome with Vencord's reporter, which loads all of Discord's
// code and tries every patch and lookup. It doesn't log in. Vencord tests its own plugins the same way, see
// scripts/generateReport.ts.
//
//   node src/userplugins/multiForward/scripts/checkDiscord.mjs             the normal version of Discord
//   node src/userplugins/multiForward/scripts/checkDiscord.mjs --canary    the test version, which gets changes first

import { execSync } from "child_process";
import { readdirSync, readFileSync, rmSync } from "fs";
import { createRequire } from "module";
import { dirname, join } from "path";
import { fileURLToPath } from "url";

const TIMEOUT_MS = 5 * 60 * 1000;

const pluginDir = join(dirname(fileURLToPath(import.meta.url)), "..");
const vencordDir = join(pluginDir, "..", "..", "..");
const distDir = join(vencordDir, "dist");
const host = process.argv.includes("--canary") ? "canary.discord.com" : "discord.com";

function buildReporter() {
    const list = () => { try { return readdirSync(distDir); } catch { return []; } };
    const before = new Set(list());

    execSync("pnpm buildReporter", { cwd: vencordDir, stdio: "pipe" });
    const script = readFileSync(join(distDir, "browser.js"), "utf8");

    for (const name of list()) {
        if (!before.has(name)) rmSync(join(distDir, name), { recursive: true });
    }
    return script;
}

const source = readdirSync(pluginDir, { recursive: true })
    .filter(name => /\.tsx?$/.test(name) && !name.endsWith(".test.ts"))
    .map(name => readFileSync(join(pluginDir, name), "utf8"))
    .join("\n");

/** The reporter doesn't say which plugin a failed lookup belongs to, so see if its search terms are in our code. */
function isOurLookup(message) {
    const terms = [...message.matchAll(/"(.+?)"(?=, "|\]|\)$)/g)].map(match => match[1]);
    return terms.length > 0 && terms.every(term => source.includes(term));
}

console.log("Building Vencord's reporter...");
const script = buildReporter();

// One of Vencord's dependencies
const puppeteer = createRequire(join(vencordDir, "package.json"))("puppeteer-core");

const browser = await puppeteer.launch({
    channel: "chrome",
    args: process.env.CI ? ["--no-sandbox"] : []
});

const problems = [];
let othersFailed = 0;
let build = "unknown";

try {
    const page = await browser.newPage();
    await page.setBypassCSP(true);
    // Discord turns away browsers that say they're headless
    await page.setUserAgent((await browser.userAgent()).replace("Headless", ""));
    await page.evaluateOnNewDocument(`if (location.host === ${JSON.stringify(host)}) {\n${script}\n}`);

    const finished = Promise.withResolvers();
    const timer = setTimeout(() => finished.reject(new Error("Discord didn't finish loading within 5 minutes")), TIMEOUT_MS);

    const handled = [];
    page.on("console", event => handled.push(handleMessage(event)));

    async function handleMessage(event) {
        const args = await Promise.all(event.args().map(arg => arg.jsonValue().catch(() => undefined)));
        if (args[0] === "[REPORTER_META]") build = args[1]?.buildNumber;
        if (args[0] !== "[Vencord]") return;

        const [, tag, message = "", detail = ""] = args;

        const patch = /^Patch by (\S+) (?:had no effect|errored|found no module)/.exec(message);
        const start = /^Failed to start (\S+)/.exec(message);
        if (patch || start) {
            if ((patch ?? start)[1] === "MultiForward") problems.push(message);
            else othersFailed++;
        } else if (tag === "Reporter:" && message === "Webpack Find Fail:") {
            if (isOurLookup(detail)) problems.push(`Lookup found nothing: ${detail}`);
            else othersFailed++;
        } else if (message === "A fatal error occurred:") {
            finished.reject(new Error("Vencord's reporter crashed"));
        } else if (tag === "Reporter:" && message === "Finished test") {
            finished.resolve();
        }
    }

    console.log(`Testing against ${host}...`);
    await page.goto(`https://${host}/login`);
    await finished.promise.finally(() => clearTimeout(timer));
    await Promise.all(handled);
} finally {
    await browser.close();
}

console.log(`\nDiscord build ${build}`);
if (othersFailed) console.log(`${othersFailed} problem(s) in other plugins, ignored.`);

if (problems.length) {
    console.error(`\n${problems.length} problem(s) in MultiForward:`);
    problems.forEach(problem => console.error(`- ${problem}`));
    process.exitCode = 1;
} else {
    console.log("MultiForward works with this version of Discord.");
}
