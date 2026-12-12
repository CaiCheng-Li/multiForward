/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { ConfirmModal } from "@components/ConfirmModal";
import ErrorBoundary from "@components/ErrorBoundary";
import { Text } from "@components/Text";
import { classNameFactory } from "@utils/css";
import { Logger } from "@utils/Logger";
import type { Message, RenderModalProps } from "@vencord/discord-types";
import { extractAndLoadChunksLazy, findExportedComponentLazy } from "@webpack";
import { closeModal, MessageStore, openModal, openModalLazy, showToast } from "@webpack/common";

import { Destination, DiscordJob, forwardMessages, getDestinationName, openDestination, parseNote, showForwardedToast, validateDestination } from "../discord";
import { stopSelecting } from "../selectionStore";
import { ForwardPreview } from "./ForwardPreview";

interface ForwardModalProps extends RenderModalProps {
    /** Used for the draft of the note, and for Discord's own checks on every row */
    message: Message;
    customPreview?: React.ReactNode;
    customValidateDestination(record: unknown): { label: string; lineClamp?: number; } | undefined;
    customSendHandler(
        destinations: Destination[],
        options: { withMessage?: string; transitionToDestination?: boolean; }
    ): Promise<void>;
}

const cl = classNameFactory("vc-multiforward-");

// The message input inside the modal looks for a modal with this key
const MODAL_KEY = "forward-modal";
const loadForwardModal = extractAndLoadChunksLazy(["{ForwardModal:", "{ForwardFailedAlertModal:"]);
const DiscordForwardModal = findExportedComponentLazy<ForwardModalProps>("ForwardModal");

function describeLeftover({ messages, note }: DiscordJob) {
    const parts: string[] = [];
    if (messages.length) parts.push(messages.length === 1 ? "1 message" : `${messages.length} messages`);
    if (note) parts.push("your added message");
    return parts.join(" and ");
}

async function run(jobs: readonly DiscordJob[], silent: boolean, total: number) {
    const leftovers = await forwardMessages(jobs, silent);
    if (!leftovers.length) return showForwardedToast(total);

    openModal(props => (
        <ConfirmModal
            {...props}
            title="Forward Failed"
            subtitle="Not everything could be forwarded to the following location(s)"
            variant="primary"
            confirmText="Retry"
            onConfirm={() => void run(leftovers, silent, total)}
        >
            <ul className={cl("failures")}>
                {leftovers.map(job => (
                    <li key={job.destination.id}>
                        <Text tag="span" weight="medium">{getDestinationName(job.destination)}</Text>
                        <Text tag="span" size="sm" defaultColor={false} className={cl("hint")}>{describeLeftover(job)}</Text>
                    </li>
                ))}
            </ul>
        </ConfirmModal>
    ));
}

export function openForwardModal(selected: readonly Message[]) {
    // Pick up edits made since the messages were selected
    const messages = selected.map(m => MessageStore.getMessage(m.channel_id, m.id) ?? m);

    openModalLazy(async () => {
        await loadForwardModal();

        return props => (
            <DiscordForwardModal
                {...props}
                message={messages[0]}
                customPreview={messages.length > 1
                    ? <ErrorBoundary noop><ForwardPreview messages={messages} /></ErrorBoundary>
                    : undefined
                }
                customValidateDestination={record => validateDestination(messages, record)}
                customSendHandler={async (destinations, { withMessage = "", transitionToDestination }) => {
                    closeModal(MODAL_KEY);
                    stopSelecting();
                    if (transitionToDestination) await openDestination(destinations[0]);

                    const { note, silent } = parseNote(withMessage);
                    await run(destinations.map(destination => ({ destination, messages, note })), silent, messages.length);
                }}
            />
        );
    }, { modalKey: MODAL_KEY }).catch(error => {
        new Logger("MultiForward").error("Failed to open the forward modal", error);
        closeModal(MODAL_KEY);
        showToast({ text: "Couldn't open the forward window", variant: "critical" });
    });
}
