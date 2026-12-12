/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import { BURST, ForwardJob, ForwardSender, GAP_MS, runJobs } from "./forwardJobs";

const REJECTED = "message rejected";
const NO_ACCESS = "no access";

/** Records what was sent. `failures` maps "destination:message" or "destination:note" to an error. */
function createSender(failures: Record<string, string> = {}) {
    const log: string[] = [];
    const sleeps: number[] = [];

    const send = async (destination: string, what: string) => {
        await Promise.resolve();
        const key = `${destination}:${what}`;
        if (failures[key]) throw failures[key];
        log.push(key);
    };

    const sender: ForwardSender<string, number> = {
        forward: (d, m) => send(d, String(m)),
        sendNote: d => send(d, "note"),
        isMessageError: e => e === REJECTED,
        sleep: async ms => void sleeps.push(ms)
    };

    return { sender, log, sleeps };
}

const job = (destination: string, messages: number[], note = ""): ForwardJob<string, number> => ({ destination, messages, note });

test("sends in order, note last, and has nothing left over", async () => {
    const { sender, log } = createSender();
    assert.deepEqual(await runJobs([job("a", [1, 2, 3], "hi")], sender), []);
    assert.deepEqual(log, ["a:1", "a:2", "a:3", "a:note"]);
});

test("every destination gets every message", async () => {
    const { sender, log } = createSender();
    assert.deepEqual(await runJobs([job("a", [1, 2]), job("b", [1, 2])], sender), []);
    assert.deepEqual(log.filter(l => l.startsWith("a")), ["a:1", "a:2"]);
    assert.deepEqual(log.filter(l => l.startsWith("b")), ["b:1", "b:2"]);
});

test("skips a rejected message and keeps going", async () => {
    const { sender, log } = createSender({ "a:2": REJECTED });
    assert.deepEqual(await runJobs([job("a", [1, 2, 3], "hi")], sender), [job("a", [2])]);
    assert.deepEqual(log, ["a:1", "a:3", "a:note"]);
});

test("stops at a destination that can't be reached without affecting the others", async () => {
    const { sender, log } = createSender({ "a:2": NO_ACCESS });
    assert.deepEqual(await runJobs([job("a", [1, 2, 3], "hi"), job("b", [1, 2, 3], "hi")], sender), [job("a", [2, 3], "hi")]);
    assert.deepEqual(log.filter(l => l.startsWith("a")), ["a:1"]);
    assert.deepEqual(log.filter(l => l.startsWith("b")), ["b:1", "b:2", "b:3", "b:note"]);
});

test("keeps messages that were rejected before the destination broke", async () => {
    const { sender } = createSender({ "a:1": REJECTED, "a:3": NO_ACCESS });
    assert.deepEqual(await runJobs([job("a", [1, 2, 3, 4])], sender), [job("a", [1, 3, 4])]);
});

test("doesn't send the note if no message made it", async () => {
    const { sender, log } = createSender({ "a:1": REJECTED });
    assert.deepEqual(await runJobs([job("a", [1], "hi")], sender), [job("a", [1], "hi")]);
    assert.deepEqual(log, []);
});

test("retrying the leftovers never repeats what already arrived", async () => {
    const failures: Record<string, string> = { "a:2": NO_ACCESS, "b:note": NO_ACCESS };
    const { sender, log } = createSender(failures);

    const leftovers = await runJobs([job("a", [1, 2, 3], "hi"), job("b", [1, 2, 3], "hi")], sender);
    assert.deepEqual(leftovers, [job("a", [2, 3], "hi"), job("b", [], "hi")]);

    for (const key in failures) delete failures[key];
    assert.deepEqual(await runJobs(leftovers, sender), []);
    assert.deepEqual([...log].sort(), ["a:1", "a:2", "a:3", "a:note", "b:1", "b:2", "b:3", "b:note"]);
});

test("only slows down after the first few messages", async () => {
    const { sender, sleeps } = createSender();
    await runJobs([job("a", [1, 2, 3, 4, 5].slice(0, BURST))], sender);
    assert.deepEqual(sleeps, []);

    await runJobs([job("a", Array.from({ length: BURST + 3 }, (_, i) => i))], sender);
    assert.deepEqual(sleeps, [GAP_MS, GAP_MS, GAP_MS]);
});
