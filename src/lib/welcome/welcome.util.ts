import { type WelcomeSettings } from "@database/models/welcome.schema";
import { type WelcomeConfig } from "@lib/welcome/welcome.types";
import {
	DEFAULT_WELCOME_MESSAGE,
	fillTemplate,
	type GreetingContext,
	isWelcomeStyle,
	WELCOME_LIMITS,
	WELCOME_PLACEHOLDERS,
	type WelcomePlaceholder,
	WELCOME_STYLES,
} from "@testify/shared";

/** The rules of the welcome system, with no Discord objects in sight. */

// Declared in `@testify/shared` so the dashboard's form validates against the same rules.
export {
	DEFAULT_WELCOME_MESSAGE,
	fillTemplate,
	type GreetingContext,
	isWelcomeStyle,
	WELCOME_LIMITS,
	WELCOME_PLACEHOLDERS,
	WELCOME_STYLES,
};

/** What each placeholder stands for, in the words the Discord panel prints beside it. */
export const PLACEHOLDER_HELP: Record<WelcomePlaceholder, string> = {
	"{user}": "إشارة للعضو",
	"{username}": "اسم المستخدم",
	"{server}": "اسم هذا السيرفر",
	"{count}": "عدد الأعضاء",
};

type AddedLater = "style" | "background";
export type StoredWelcomeSettings = Omit<WelcomeSettings, AddedLater> & Partial<Pick<WelcomeSettings, AddedLater>>;

/** Folds the old `isEmbed` flag into the three-way style, so no other file knows it existed. */
export function normaliseWelcome(settings: StoredWelcomeSettings | null): WelcomeConfig | null {
	if (settings === null) return null;

	return {
		channelId: settings.channelId,
		message: settings.message,
		style: settings.style ?? (settings.isEmbed ? "embed" : "text"),
		hasBackground: (settings.background?.data.byteLength ?? 0) > 0,
	};
}

interface BackgroundCheck {
	ok: boolean;
	reason?: string;
}

/** Whether an uploaded file can be used as a card background. */
export function checkBackground(file: {
	contentType: string | null;
	size: number;
	width?: number | null;
}): BackgroundCheck {
	if (!file.contentType?.startsWith("image/")) {
		return { ok: false, reason: "هذه ليست صورة قم بتحميل PNG أو JPG أو WebP." };
	}

	if (file.contentType.includes("gif")) {
		return { ok: false, reason: "لا يمكن استخدام GIF المتحركة - البطاقة هي صورة ثابتة. جرب PNG أو JPG." };
	}

	if (file.size > WELCOME_LIMITS.maxBackgroundBytes) {
		const megabytes = Math.round(WELCOME_LIMITS.maxBackgroundBytes / 1024 / 1024);
		return { ok: false, reason: `هذه الصورة كبيرة جداً، أبقيها تحت ${megabytes} (م.بي).` };
	}

	return { ok: true };
}
