/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { findGroupChildrenByChildId, NavContextMenuPatchCallback } from "@api/ContextMenu";
import ErrorBoundary from "@components/ErrorBoundary";
import definePlugin from "@utils/types";
import type { Channel, Message } from "@vencord/discord-types";
import { Menu } from "@webpack/common";

import { ForwardMultipleIcon } from "./components/icons";
import { MessageOverlay } from "./components/MessageOverlay";
import { SelectionBar } from "./components/SelectionBar";
import { ToolbarButton } from "./components/ToolbarButton";
import { canStartSelecting, deselect, startSelecting, stopSelecting } from "./selectionStore";
import managedStyle from "./styles.css?managed";

const patchMessageMenu: NavContextMenuPatchCallback = (children, { message }: { message?: Message; }) => {
    // Only next to Discord's own item, which is missing where forwarding isn't allowed
    const group = findGroupChildrenByChildId("forward", children);
    if (!group || !message || !canStartSelecting(message)) return;

    group.splice(group.findIndex(item => item?.props.id === "forward") + 1, 0,
        <Menu.MenuItem
            id="vc-multiforward"
            label="Forward Multiple"
            icon={ForwardMultipleIcon}
            leadingAccessory={{ type: "icon", icon: ForwardMultipleIcon }}
            action={() => startSelecting(message)}
        />
    );
};

export default definePlugin({
    name: "MultiForward",
    description: "Select several messages and forward them all at once. Right-click a message and pick \"Forward Multiple\", or hold shift and click its Forward button",
    tags: ["Chat", "Utility"],
    authors: [{ name: "CaiCheng-Li", id: 0n }],
    managedStyle,

    patches: [
        {
            // Put the selection bar between the message list and the chat input
            find: "this.renderMessageBanner(",
            replacement: {
                match: /,(\i)\?null:this\.renderMessageBanner\(/,
                replace: ",$self.renderSelectionBar(this.props)$&"
            }
        },
        {
            // Turn Forward into Forward Multiple while holding shift
            find: "#{intl::MESSAGE_UTILITIES_A11Y_LABEL}),children",
            replacement: {
                match: /(?<=\(0,\i\.jsx\)\()(\i\.\i),\{(?=[^{}]+\},"forward"\))(?<=isExpanded:(\i),.+?)/,
                replace: "$self.ToolbarButton,{Button:$1,toolbar:arguments[0],isExpanded:$2,"
            }
        }
    ],

    contextMenus: {
        "message": patchMessageMenu,
        "message-actions": patchMessageMenu
    },

    flux: {
        MESSAGE_DELETE({ channelId, id }: { channelId: string; id: string; }) {
            deselect(channelId, [id]);
        },
        MESSAGE_DELETE_BULK({ channelId, ids }: { channelId: string; ids: string[]; }) {
            deselect(channelId, ids);
        }
    },

    stop: stopSelecting,

    ToolbarButton,

    // Forwarded messages render their content as a message inside the message. Only the outer one is selectable.
    renderMessageAccessory: ({ message, isMessageSnapshot }) => isMessageSnapshot ? null : <MessageOverlay message={message} />,

    renderSelectionBar: ({ channel, hasModalOpen }: { channel: Channel; hasModalOpen: boolean; }) => (
        <ErrorBoundary noop>
            <SelectionBar channel={channel} hasModalOpen={hasModalOpen} />
        </ErrorBoundary>
    )
});
