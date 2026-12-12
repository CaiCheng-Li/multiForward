/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { Button } from "@components/Button";
import { Text } from "@components/Text";
import { classNameFactory } from "@utils/css";
import type { Channel, Message } from "@vencord/discord-types";
import { useEffect, useRef } from "@webpack/common";

import { isFull, Selection } from "../selection";
import { stopSelecting, trackOpenChat, useSelection } from "../selectionStore";
import { openForwardModal } from "./ForwardModal";
import { ForwardIcon } from "./icons";

const cl = classNameFactory("vc-multiforward-");

/** Escape first closes whatever is on top of the chat, so stay out of the way of these. */
const HAS_OWN_ESCAPE = "input, textarea, [contenteditable=true], [role=dialog], [role=menu]";

function useEscape(ref: React.RefObject<HTMLElement | null>, enabled: boolean, onEscape: () => void) {
    useEffect(() => {
        // The chat may live in a popout
        const win = ref.current?.ownerDocument.defaultView;
        if (!enabled || !win) return;

        const onKeyDown = (e: KeyboardEvent) => {
            if (e.key !== "Escape" || (e.target as Element).closest?.(HAS_OWN_ESCAPE)) return;
            // Hidden behind a full screen page such as server settings
            if (!ref.current?.checkVisibility({ visibilityProperty: true })) return;

            // Escape also marks the channel as read
            e.preventDefault();
            e.stopPropagation();
            onEscape();
        };

        win.addEventListener("keydown", onKeyDown, true);
        return () => win.removeEventListener("keydown", onKeyDown, true);
    }, [enabled, onEscape]);
}

function Bar({ selection, hasModalOpen }: { selection: Selection<Message>; hasModalOpen: boolean; }) {
    const ref = useRef<HTMLDivElement>(null);
    useEscape(ref, !hasModalOpen, stopSelecting);

    const count = selection.messages.length;

    return (
        <div ref={ref} className={cl("bar")} role="group" aria-label="Forward multiple messages">
            <div className={cl("status")}>
                <Text tag="span" aria-live="polite">
                    {count === 0 ? "Select messages to forward" : `${count} ${count === 1 ? "message" : "messages"} selected`}
                </Text>
                <Text tag="span" size="sm" defaultColor={false} className={cl("hint")}>
                    {isFull(selection) ? "That's the most you can forward at once" : "Shift+click to select a range"}
                </Text>
            </div>
            <Button size="small" variant="secondary" onClick={stopSelecting}>Cancel</Button>
            <Button size="small" className={cl("forward")} disabled={count === 0} onClick={() => openForwardModal(selection.messages)}>
                Forward
                <ForwardIcon width={16} height={16} />
            </Button>
        </div>
    );
}

/** Sits right above the chat input of every open chat and takes its place while selecting. */
export function SelectionBar({ channel, hasModalOpen }: { channel: Channel; hasModalOpen: boolean; }) {
    const selection = useSelection(s => s?.channelId === channel.id ? s : null);
    useEffect(() => trackOpenChat(channel.id), [channel.id]);

    return selection && <Bar selection={selection} hasModalOpen={hasModalOpen} />;
}
