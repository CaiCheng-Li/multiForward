/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { Text } from "@components/Text";
import { classNameFactory } from "@utils/css";
import type { BasicMessage, Message } from "@vencord/discord-types";
import { ChannelStore, GuildMemberStore, Parser } from "@webpack/common";

const cl = classNameFactory("vc-multiforward-");

const MAX_LINES = 2;

function getAuthorName({ author, channel_id }: Message) {
    const guildId = ChannelStore.getChannel(channel_id)?.guild_id;
    return guildId && GuildMemberStore.getNick(guildId, author.id) || author.globalName || author.username;
}

function count(n: number, noun: string) {
    return n === 1 ? `1 ${noun}` : `${n} ${noun}s`;
}

function getSummary(message: Message) {
    // A message that was itself forwarded keeps everything in its snapshot
    const { content, attachments, embeds, stickerItems }: BasicMessage = message.messageSnapshots[0]?.message ?? message;

    if (content) return Parser.parseInlineReply(content, true, { channelId: message.channel_id, messageId: message.id });
    if (attachments.length) return count(attachments.length, attachments.every(a => a.content_type?.startsWith("image/")) ? "image" : "attachment");
    if (stickerItems.length) return count(stickerItems.length, "sticker");
    if (embeds.length) return embeds[0].rawTitle || count(embeds.length, "embed");
    return "Message";
}

/** Same spot and look as Discord's preview of a single message. */
export function ForwardPreview({ messages }: { messages: readonly Message[]; }) {
    return (
        <div className={cl("preview")}>
            <Text weight="medium">{messages.length} messages</Text>
            {messages.slice(0, MAX_LINES).map(message => (
                <Text key={message.id} size="sm" defaultColor={false} className={cl("preview-line")}>
                    <span className={cl("preview-author")}>{getAuthorName(message)}:</span> {getSummary(message)}
                </Text>
            ))}
        </div>
    );
}
