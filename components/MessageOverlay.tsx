/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { classNameFactory } from "@utils/css";
import { classes } from "@utils/misc";
import type { Message } from "@vencord/discord-types";
import { findComponentByCodeLazy } from "@webpack";
import { Clickable } from "@webpack/common";

import { isFull, isSelected } from "../selection";
import { canForward, clickMessage, useSelection } from "../selectionStore";

const cl = classNameFactory("vc-multiforward-");

// The tick box Discord shows on each row of the forward modal
const CheckboxIndicator = findComponentByCodeLazy<{ checked: boolean; disabled?: boolean; }>('usageVariant:"indicator"');

/** Covers a whole message while selecting, so that a click anywhere on it counts and links or images don't open. */
export function MessageOverlay({ message }: { message: Message; }) {
    const state = useSelection(selection => {
        if (selection?.channelId !== message.channel_id) return "off";
        if (isSelected(selection, message.id)) return "selected";
        return isFull(selection) ? "disabled" : "unselected";
    });

    if (state === "off" || !canForward(message)) return null;

    const checked = state === "selected";
    const disabled = state === "disabled";

    return (
        <Clickable
            className={classes(cl("overlay"), cl({ selected: checked, disabled }))}
            role="checkbox"
            aria-checked={checked}
            aria-disabled={disabled}
            aria-label={`Select message from ${message.author.username}`}
            // Shift+click would select text otherwise
            onMouseDown={e => e.shiftKey && e.preventDefault()}
            onClick={e => {
                // Other plugins act on clicked messages
                e.stopPropagation();
                if (!disabled) clickMessage(message, e.shiftKey);
            }}
        >
            <span className={cl("checkbox")}>
                <CheckboxIndicator checked={checked} disabled={disabled} />
            </span>
        </Clickable>
    );
}
