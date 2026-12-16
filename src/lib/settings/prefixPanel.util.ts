import { instanceConfig } from "@config/instance";
import { type ContainerMessage } from "@lib/discord/discord.types";
import { PREFIX_LIMITS, PREFIX_PANEL_ID } from "@lib/settings/settings.constants";
import { type PrefixPanelState } from "@lib/settings/settings.types";
import { settingsScreen, statusDot, switchAction } from "@lib/settings/settingsScreen.util";

/** The prefix for text commands, from one screen rather than four subcommands. */

/** A prefix with a space in it can never match, and one that is only whitespace would match every message. */
export function checkPrefix(raw: string): { ok: true; value: string } | { ok: false; reason: string } {
	const value = raw.trim();

	if (value.length === 0) return { ok: false, reason: "لا يمكن أن يكون المقبل فارغًا." };
	if (value.length > PREFIX_LIMITS.maxLength) {
		return { ok: false, reason: `إبقيه ${PREFIX_LIMITS.maxLength} أرقام أو أقل.` };
	}
	if (/\s/.test(value)) return { ok: false, reason: "لا يمكن أن يحتوي الممثل على مساحات - لا شيء يمكن أن يتطابق مع ذلك." };

	return { ok: true, value };
}

export function prefixPanel(state: PrefixPanelState, ownerId: string): ContainerMessage {
	return settingsScreen({
		id: PREFIX_PANEL_ID,
		ownerId,
		category: "settings",
		title: "⁇ ️ إضافة إرشادات نصية",
		status: state.isEnabled
			? `يمكن لأعضاء العمل بأوامر \`${state.prefix}help\` وكذلك \`/help\`.`
			: "أوامر النص غير موجودة هنا وأوامر \"سلاش\" لا تزال تعمل.",
		...(state.note !== undefined ? { note: state.note } : {}),
		rows: [
			{ label: "بادئة الأوامر", value: `\`${state.prefix}\``, action: { action: "edit", label: "تغيير" } },
			{ label: "أوامر البادئة", value: statusDot(state.isEnabled) },
		],
		actions: [
			switchAction(state.isEnabled),
			{
				action: "reset",
				label: `إعادة تعيين ${instanceConfig().defaultPrefix}`,
				disabled: state.prefix === instanceConfig().defaultPrefix,
			},
		],
		footer: "ذكر البوت يعمل كإضافة أيضاً، مهما كان هذا الموضح.",
	});
}
