/*
 * Vencord, a Discord client mod
 * Copyright (c) 2026 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { IconComponent } from "@utils/types";

/** Discord's own forward arrow. Its icon isn't reliably findable, and the toast passes the colour as a prop. */
export const ForwardIcon: IconComponent = ({ height = 24, width = 24, color = "currentColor", className }) => (
    <svg width={width} height={height} className={className} viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path
            fill={color}
            d="M21.7 7.3a1 1 0 0 1 0 1.4l-5 5a1 1 0 0 1-1.4-1.4L18.58 9H13a7 7 0 0 0-7 7v4a1 1 0 1 1-2 0v-4a9 9 0 0 1 9-9h5.59l-3.3-3.3a1 1 0 0 1 1.42-1.4l5 5Z"
        />
    </svg>
);

/** The forward arrow with a second head, like the usual "reply all" icon. */
export const ForwardMultipleIcon: IconComponent = ({ height = 24, width = 24, className }) => (
    <svg width={width} height={height} className={className} viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <path
            fill="currentColor"
            d="M16.7 7.3a1 1 0 0 1 0 1.4l-5 5a1 1 0 0 1-1.4-1.4L13.58 9H11a7 7 0 0 0-7 7v4a1 1 0 1 1-2 0v-4a9 9 0 0 1 9-9h2.59l-3.3-3.3a1 1 0 0 1 1.42-1.4l5 5Z"
        />
        <path
            fill="currentColor"
            d="M15.3 2.3a1 1 0 0 1 1.4 0l5 5a1 1 0 0 1 0 1.4l-5 5a1 1 0 0 1-1.4-1.4L19.58 8l-4.3-4.3a1 1 0 0 1 .02-1.4Z"
        />
    </svg>
);
