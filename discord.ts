/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { sendMessage } from "@utils/discord";
import { Logger } from "@utils/Logger";
import type { Channel, Message } from "@vencord/discord-types";
import { MessageFlags, MessageReferenceType } from "@vencord/discord-types/enums";
import { findByCodeLazy, findByPropsLazy } from "@webpack";
import { ChannelActionCreators, ChannelRouter, ChannelStore, PermissionsBits, PermissionStore, RelationshipStore, showToast, UserStore } from "@webpack/common";

import { ForwardIcon } from "./components/icons";
import { ForwardJob, ForwardSender, runJobs } from "./forwardJobs";

/** What Discord's forward modal hands out for each row that was ticked. */
export interface Destination {
    type: "user" | "channel";
    id: string;
}

export type DiscordJob = ForwardJob<Destination, Message>;
type Unavailable = { label: string; lineClamp?: number; } | undefined;

// Turns the text of a chat input into what the API wants, for example :emoji: into <:emoji:id>
const MessageParser: { parse(channel: Channel, text: string): { content: string; }; } = findByPropsLazy("parse", "unparseWithMeta");
const getUnavailableReason: (message: Message, origin: Channel | undefined, destination: unknown) => Unavailable = findByCodeLazy("getDestinationIsUnavailable");

/** If another message to the same channel fails, Discord drops ours without ever settling its promise. */
const SEND_TIMEOUT_MS = 2 * 60 * 1000;
const UNKNOWN_MESSAGE = 10008;
const SILENT = /^@silent(?:\s|$)/;

const logger = new Logger("MultiForward");

async function resolveChannelId({ type, id }: Destination): Promise<string> {
    if (type === "channel") return id;
    return ChannelStore.getDMFromUserId(id) ?? await ChannelActionCreators.getOrEnsurePrivateChannel(id);
}

async function send(destination: Destination, text: string, options: Record<string, unknown>) {
    const channelId = await resolveChannelId(destination);
    const { content } = MessageParser.parse(ChannelStore.getChannel(channelId), text);

    let timer: ReturnType<typeof setTimeout> | undefined;
    const timeout = new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error("Timed out")), SEND_TIMEOUT_MS);
    });

    try {
        await Promise.race([
            sendMessage(channelId, { content }, false, { location: "forwarding", eagerDispatch: false, ...options } as {}),
            timeout
        ]);
    } catch (error) {
        logger.error(`Failed to forward to ${destination.type} ${destination.id}`, error);
        throw error;
    } finally {
        clearTimeout(timer);
    }
}

/** @param target Channel or user. Users never have slowmode. */
function isSlowedDown(target: any) {
    return target?.rateLimitPerUser > 0 && !PermissionStore.can(PermissionsBits.BYPASS_SLOWMODE, target);
}

function createSender(silent: boolean): ForwardSender<Destination, Message> {
    const flags = silent ? MessageFlags.SUPPRESS_NOTIFICATIONS : 0;

    return {
        forward: (destination, message) => send(destination, "", {
            flags,
            messageReference: {
                type: MessageReferenceType.FORWARD,
                guild_id: ChannelStore.getChannel(message.channel_id)?.guild_id,
                channel_id: message.channel_id,
                message_id: message.id
            }
        }),
        async sendNote(destination, note) {
            // The forward already used up the one message that slowmode allows. The modal warns about this.
            if (!isSlowedDown(ChannelStore.getChannel(destination.id))) await send(destination, note, { flags });
        },
        isMessageError: (error: any) => error?.status === 400 || error?.body?.code === UNKNOWN_MESSAGE,
        sleep: ms => new Promise(resolve => setTimeout(resolve, ms))
    };
}

export function forwardMessages(jobs: readonly DiscordJob[], silent: boolean) {
    return runJobs(jobs, createSender(silent));
}

/** Like in the chat input, starting the note with @silent turns off notifications for everything that gets sent. */
export function parseNote(text: string) {
    return { silent: SILENT.test(text), note: text.replace(SILENT, "").trim() };
}

export function showForwardedToast(count: number) {
    showToast({
        text: count === 1 ? "Message forwarded!" : `${count} messages forwarded!`,
        icon: ForwardIcon,
        iconColor: "var(--icon-feedback-positive)"
    });
}

/** Opening the chat is a nicety, so never let it get in the way of sending. */
export async function openDestination(destination: Destination) {
    try {
        ChannelRouter.transitionToChannel(await resolveChannelId(destination));
    } catch (error) {
        logger.error("Failed to open the destination", error);
    }
}

/**
 * Discord only checks the first message by itself, so check the others the same way.
 *
 * @param record Channel or user shown in the forward modal
 * @returns Why the row has to be greyed out
 */
export function validateDestination(messages: readonly Message[], record: any): Unavailable {
    if (messages.length < 2) return;

    if (isSlowedDown(record))
        return { label: "Slowmode only allows one message at a time", lineClamp: 2 };

    const origin = ChannelStore.getChannel(messages[0].channel_id);
    for (const message of messages.slice(1)) {
        const reason = getUnavailableReason(message, origin, record);
        if (reason) return reason;
    }
}

function getUserName(id: string) {
    const user = UserStore.getUser(id);
    return RelationshipStore.getNickname(id) || user?.globalName || user?.username || "Unknown User";
}

export function getDestinationName({ type, id }: Destination) {
    if (type === "user") return getUserName(id);

    const channel = ChannelStore.getChannel(id);
    if (!channel) return "Unknown Channel";
    if (channel.isDM()) return getUserName(channel.recipients[0]);
    if (channel.isGroupDM()) return channel.name || channel.recipients.map(getUserName).join(", ");
    return channel.isThread() ? channel.name : `#${channel.name}`;
}
