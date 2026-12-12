/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

// Checks the plugin's code: lint, formatting, types, unit tests and a full Vencord build.
//
//   node src/userplugins/multiForward/scripts/check.mjs          check everything
//   node src/userplugins/multiForward/scripts/check.mjs --fix    also fix what lint and formatting can fix themselves

import { execSync } from "child_process";
import { readdirSync } from "fs";
import { dirname, join, relative } from "path";
import { fileURLToPath } from "url";

const pluginDir = join(dirname(fileURLToPath(import.meta.url)), "..");
const vencordDir = join(pluginDir, "..", "..", "..");
const fix = process.argv.includes("--fix");

// Passed to the tools one by one, because they skip folders that Vencord's .gitignore covers, like src/userplugins
const files = readdirSync(pluginDir, { recursive: true, withFileTypes: true })
    .filter(entry => entry.isFile())
    .map(entry => relative(vencordDir, join(entry.parentPath, entry.name)).replaceAll("\\", "/"))
    .filter(file => !file.includes("/.git/"));
const withExtension = pattern => files.filter(file => pattern.test(file)).join(" ");

const run = (command, stdio = "inherit") => execSync(`pnpm exec ${command}`, { cwd: vencordDir, stdio, encoding: "utf8" });

const checks = {
    lint() {
        const lint = `oxlint ${fix ? "--fix " : ""}${withExtension(/\.(tsx?|mjs)$/)}`;
        // One pass skips fixes that overlap, like a missing header above unsorted imports
        if (fix) try { run(lint, "ignore"); } catch { }
        run(lint);
    },
    format() {
        run(`oxfmt ${fix ? "" : "--check "}${withExtension(/\.(css|yml)$/)}`);
    },
    types() {
        let output = "";
        try {
            run("tsc --noEmit --pretty false", "pipe");
        } catch (error) {
            output = error.stdout;
            if (!/error TS\d+/.test(output)) throw new Error(output || error.message);
        }

        // tsc always checks all of Vencord, whose own errors aren't ours to fix
        const errors = output.split(/\r?\n(?=\S)/).filter(line => /error TS\d+/.test(line));
        const ours = errors.filter(line => line.startsWith("src/userplugins/multiForward/"));
        if (ours.length) throw new Error(ours.join("\n"));
        console.log(errors.length ? `No errors here, ${errors.length} in other parts of Vencord.` : "No errors.");
    },
    tests() {
        run(`tsx --test ${withExtension(/\.test\.ts$/)}`);
    },
    build() {
        execSync("pnpm build", { cwd: vencordDir, stdio: "inherit" });
    }
};

const failed = [];
for (const [name, check] of Object.entries(checks)) {
    console.log(`\n== ${name}`);
    try {
        check();
    } catch (error) {
        // Tools that inherit our output have already printed what's wrong
        if (!error.status) console.error(error.message);
        failed.push(name);
    }
}

console.log(failed.length ? `\nFailed: ${failed.join(", ")}` : "\nAll checks passed.");
process.exitCode = failed.length ? 1 : 0;
