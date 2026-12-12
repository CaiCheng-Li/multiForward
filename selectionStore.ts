/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import type { Message } from "@vencord/discord-types";
import { findByCodeLazy } from "@webpack";
import { MessageStore, React } from "@webpack/common";

import { isSelected, remove, Selection, selectRange, toggle } from "./selection";

const isForwardable: (message: Message) => boolean = findByCodeLazy("FORWARDABLE.has(", "FORWARDING_DISABLED");

let selection: Selection<Message> | null = null;
const listeners = new Set<() => void>();

/** How many chat views show each channel. A thread can be open both in the sidebar and in a popout. */
const openChats = new Map<string, number>();

function update(next: Selection<Message> | null) {
    if (next === selection) return;

    selection = next;
    listeners.forEach(listener => listener());
}

function subscribe(listener: () => void) {
    listeners.add(listener);
    return () => void listeners.delete(listener);
}

/** @param selector Must return the same value for the same selection, so no new objects */
export function useSelection<T>(selector: (selection: Selection<Message> | null) => T): T {
    return React.useSyncExternalStore(subscribe, () => selector(selection));
}

export function canForward(message: Message) {
    // A message that's still sending doesn't have its real id yet
    return message.state !== "SENDING" && isForwardable(message);
}

/** Selecting only makes sense for messages in a chat that's on screen, not for search results or pins further up. */
export function canStartSelecting(message: Message) {
    return selection?.channelId !== message.channel_id
        && openChats.has(message.channel_id)
        && MessageStore.getMessage(message.channel_id, message.id) != null
        && canForward(message);
}

export function startSelecting(message: Message) {
    update({ channelId: message.channel_id, messages: [message], anchorId: message.id });
}

export function stopSelecting() {
    update(null);
}

export function clickMessage(message: Message, extendRange: boolean) {
    if (selection?.channelId !== message.channel_id) return;

    if (!extendRange || isSelected(selection, message.id))
        return update(toggle(selection, message));

    // Blocked and ignored messages are collapsed in chat, so don't sweep them up unseen
    const available = MessageStore.getMessages(message.channel_id)._array
        .filter(m => canForward(m) && (m.id === message.id || !m.blocked && !m.ignored));

    update(selectRange(selection, message, available));
}

export function deselect(channelId: string, ids: string[]) {
    if (selection?.channelId === channelId)
        update(remove(selection, ids));
}

/** @returns Cleanup function. Closing the last chat for a channel also ends selecting in it. */
export function trackOpenChat(channelId: string) {
    openChats.set(channelId, (openChats.get(channelId) ?? 0) + 1);

    return () => {
        const left = openChats.get(channelId)! - 1;
        if (left > 0) return void openChats.set(channelId, left);

        openChats.delete(channelId);
        if (selection?.channelId === channelId) stopSelecting();
    };
}
