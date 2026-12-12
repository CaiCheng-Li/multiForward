/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

// Pure selection rules. Keep this file free of @webpack imports so the tests can run in Node.

export const MAX_SELECTED = 25;

export interface Selection<M extends { id: string; }> {
    channelId: string;
    /** Always oldest first, which is also the order they get forwarded in. */
    messages: readonly M[];
    /** The last message that was clicked. Shift+click selects from here. */
    anchorId: string;
}

/** Snowflakes grow over time, so a shorter one is always older. */
function compareIds(a: string, b: string) {
    return a.length - b.length || (a < b ? -1 : a > b ? 1 : 0);
}

export function isSelected(selection: Selection<any>, id: string) {
    return selection.messages.some(m => m.id === id);
}

export function isFull(selection: Selection<any>) {
    return selection.messages.length >= MAX_SELECTED;
}

function add<M extends { id: string; }>(selection: Selection<M>, candidates: readonly M[]): Selection<M> {
    const room = MAX_SELECTED - selection.messages.length;
    const added = candidates.filter(m => !isSelected(selection, m.id)).slice(0, room);
    if (!added.length) return selection;

    return {
        ...selection,
        messages: [...selection.messages, ...added].sort((a, b) => compareIds(a.id, b.id))
    };
}

export function remove<M extends { id: string; }>(selection: Selection<M>, ids: readonly string[]): Selection<M> {
    const messages = selection.messages.filter(m => !ids.includes(m.id));
    return messages.length === selection.messages.length ? selection : { ...selection, messages };
}

export function toggle<M extends { id: string; }>(selection: Selection<M>, message: M): Selection<M> {
    if (isSelected(selection, message.id))
        return { ...remove(selection, [message.id]), anchorId: message.id };

    return isFull(selection) ? selection : { ...add(selection, [message]), anchorId: message.id };
}

/**
 * Select everything between the anchor and `message`.
 * Fills up starting at the anchor, so hitting the limit cuts off the far end.
 *
 * @param available Every selectable message in the channel, in any order
 */
export function selectRange<M extends { id: string; }>(selection: Selection<M>, message: M, available: readonly M[]): Selection<M> {
    const { anchorId } = selection;
    const forwards = compareIds(anchorId, message.id) <= 0;
    const [oldest, newest] = forwards ? [anchorId, message.id] : [message.id, anchorId];

    const range = available
        .filter(m => compareIds(m.id, oldest) >= 0 && compareIds(m.id, newest) <= 0)
        .sort((a, b) => forwards ? compareIds(a.id, b.id) : compareIds(b.id, a.id));

    return { ...add(selection, range), anchorId: message.id };
}
