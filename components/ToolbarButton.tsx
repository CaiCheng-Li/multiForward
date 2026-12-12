/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import type { MessagePopoverButtonItem } from "@api/MessagePopover";
import ErrorBoundary from "@components/ErrorBoundary";
import type { Message } from "@vencord/discord-types";
import { findByCodeLazy } from "@webpack";
import type { ComponentType } from "react";

import { canStartSelecting, startSelecting } from "../selectionStore";
import { ForwardMultipleIcon } from "./icons";

// What the toolbar itself uses to show more buttons while holding shift
const useIsShiftHeld: (win?: Window) => boolean = findByCodeLazy("arguments[0]:window", ".size&&(");

type NativeButton = Pick<MessagePopoverButtonItem, "label" | "icon" | "onClick">;

interface ToolbarButtonProps extends NativeButton {
    Button: ComponentType<MessagePopoverButtonItem>;
    toolbar: { message: Message; messageWindow?: Window; };
    isExpanded: boolean;
}

function ToolbarButtonInner({ Button, toolbar: { message, messageWindow }, isExpanded, ...forward }: ToolbarButtonProps) {
    // isExpanded alone isn't enough because ShowAllMessageButtons keeps it on. Shift alone isn't either, because the
    // toolbar ignores it during keyboard navigation and while one of its popouts is open.
    const isShiftHeld = useIsShiftHeld(messageWindow);

    if (!isExpanded || !isShiftHeld || !canStartSelecting(message))
        return <Button {...forward} />;

    return <Button label="Forward Multiple" icon={ForwardMultipleIcon} onClick={() => startSelecting(message)} />;
}

/** The Forward button of the toolbar on a hovered message. Holding shift turns it into Forward Multiple. */
export const ToolbarButton = ErrorBoundary.wrap(ToolbarButtonInner, {
    message: "Failed to render the Forward Multiple button",
    fallback: ({ wrappedProps: { Button, label, icon, onClick } }) => <Button label={label} icon={icon} onClick={onClick} />
});
