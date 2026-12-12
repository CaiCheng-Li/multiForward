/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

// Decides what gets sent when. Keep this file free of @webpack imports so the tests can run in Node.

/** Discord allows about 5 messages per 5 seconds in a channel, so slow down to that rate after the first few. */
export const BURST = 5;
export const GAP_MS = 1000;

export interface ForwardJob<D, M> {
    destination: D;
    messages: readonly M[];
    /** Optional text sent after the forwards. */
    note: string;
}

export interface ForwardSender<D, M> {
    forward(destination: D, message: M): Promise<void>;
    sendNote(destination: D, note: string): Promise<void>;
    /** Whether only this one message was rejected, as opposed to nothing getting through to the destination. */
    isMessageError(error: unknown): boolean;
    sleep(ms: number): Promise<void>;
}

async function runJob<D, M>(job: ForwardJob<D, M>, sender: ForwardSender<D, M>): Promise<ForwardJob<D, M> | null> {
    const { destination, messages } = job;
    const failed: M[] = [];

    for (const [i, message] of messages.entries()) {
        if (i >= BURST) await sender.sleep(GAP_MS);

        try {
            await sender.forward(destination, message);
        } catch (error) {
            if (!sender.isMessageError(error))
                return { ...job, messages: [...failed, ...messages.slice(i)] };

            failed.push(message);
        }
    }

    let { note } = job;
    // A note on its own makes no sense, so hold it back until something was forwarded.
    // No messages at all means only the note is left over from an earlier attempt.
    if (note && (!messages.length || failed.length < messages.length)) {
        try {
            await sender.sendNote(destination, note);
            note = "";
        } catch { }
    }

    return failed.length || note ? { destination, messages: failed, note } : null;
}

/**
 * Destinations run side by side. Within one, messages go out one at a time to keep their order.
 *
 * @returns One job per destination that didn't get everything, holding just what's missing
 */
export async function runJobs<D, M>(jobs: readonly ForwardJob<D, M>[], sender: ForwardSender<D, M>) {
    const leftovers = await Promise.all(jobs.map(job => runJob(job, sender)));
    return leftovers.filter(job => job != null);
}
