/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import assert from "node:assert/strict";
import { test } from "node:test";

import { isFull, isSelected, MAX_SELECTED, remove, Selection, selectRange, toggle } from "./selection";

type Msg = { id: string; };

const msgs = (...ids: (string | number)[]): Msg[] => ids.map(id => ({ id: String(id) }));
const range = (from: number, to: number) => msgs(...Array.from({ length: to - from + 1 }, (_, i) => from + i));
const ids = (s: Selection<Msg>) => s.messages.map(m => m.id);

const select = (messages: Msg[], anchorId = messages[0]?.id ?? ""): Selection<Msg> => ({ channelId: "c", messages, anchorId });

test("toggling adds and removes a message", () => {
    const one = select(msgs(100));
    const two = toggle(one, { id: "101" });
    assert.deepEqual(ids(two), ["100", "101"]);
    assert.ok(isSelected(two, "101"));

    assert.deepEqual(ids(toggle(two, { id: "100" })), ["101"]);
    assert.deepEqual(ids(one), ["100"], "the old selection is left alone");
});

test("messages stay oldest first no matter the click order", () => {
    let s = select(msgs(105));
    for (const m of msgs(103, 109, 101)) s = toggle(s, m);
    assert.deepEqual(ids(s), ["101", "103", "105", "109"]);
});

test("ids of different lengths sort by age, not alphabetically", () => {
    const s = toggle(select(msgs("1000000000000000000")), { id: "999999999999999999" });
    assert.deepEqual(ids(s), ["999999999999999999", "1000000000000000000"]);
});

test("a full selection can shrink but not grow", () => {
    const full = select(range(100, 100 + MAX_SELECTED - 1));
    assert.ok(isFull(full));
    assert.equal(toggle(full, { id: "999" }), full);

    const smaller = toggle(full, { id: "100" });
    assert.equal(smaller.messages.length, MAX_SELECTED - 1);
    assert.equal(toggle(smaller, { id: "999" }).messages.length, MAX_SELECTED);
});

test("shift+click selects everything in between, in both directions", () => {
    const available = range(100, 120);
    assert.deepEqual(ids(selectRange(select(msgs(105)), { id: "108" }, available)), ["105", "106", "107", "108"]);
    assert.deepEqual(ids(selectRange(select(msgs(105)), { id: "102" }, available)), ["102", "103", "104", "105"]);
});

test("shift+click skips messages that aren't available", () => {
    const s = selectRange(select(msgs(105)), { id: "108" }, msgs(105, 107, 108));
    assert.deepEqual(ids(s), ["105", "107", "108"]);
});

test("shift+click continues from the last clicked message", () => {
    const available = range(100, 120);
    const s = selectRange(select(msgs(100)), { id: "102" }, available);
    assert.deepEqual(ids(selectRange(s, { id: "104" }, available)), ["100", "101", "102", "103", "104"]);
});

test("a range that doesn't fit keeps the end next to the anchor", () => {
    const available = range(100, 199);

    const down = selectRange(select(msgs(100)), { id: "199" }, available);
    assert.equal(down.messages.length, MAX_SELECTED);
    assert.equal(down.messages[0].id, "100");
    assert.equal(down.messages.at(-1)!.id, String(100 + MAX_SELECTED - 1));

    const up = selectRange(select(msgs(199)), { id: "100" }, available);
    assert.equal(up.messages.length, MAX_SELECTED);
    assert.equal(up.messages.at(-1)!.id, "199");
    assert.equal(up.messages[0].id, String(199 - MAX_SELECTED + 1));
});

test("removing unknown ids returns the same selection", () => {
    const s = select(msgs(100, 101));
    assert.equal(remove(s, ["5"]), s);
    assert.deepEqual(ids(remove(s, ["100", "101"])), []);
});
