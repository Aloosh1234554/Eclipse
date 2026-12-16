import { customId } from "@core/button";
import { channelSelect, row } from "@lib/discord/components.util";
import { withoutPings } from "@lib/discord/containers.util";
import { type ContainerMessage } from "@lib/discord/discord.types";
import { settingsScreen, statusDot, switchAction } from "@lib/settings/settingsScreen.util";
import { GOODBYE_PANEL_ID } from "@lib/welcome/welcome.constants";
import { PLACEHOLDER_HELP } from "@lib/welcome/welcome.util";
import { type GoodbyeSettings, WELCOME_PLACEHOLDERS } from "@testify/shared";

const STYLE_LABELS = { text: "رسالة نصية", embed: "Embed" } as const;

export function goodbyePanel(
	settings: GoodbyeSettings,
	ownerId: string,
	note?: string,
): ContainerMessage & { allowedMentions: { parse: [] } } {
	const status = settings.enabled
		? `${statusDot(true)} - وداعاً يُنشر في <#${settings.channelId ?? ""}> عندما يرحل أحدهم.`
		: settings.channelId === null
			? `${statusDot(false)} -اختر قناة أسفل، ثم تشغيلها.`
			: `${statusDot(false)} - لا أحد يقال وداعاً بعد.`;

	const placeholders = WELCOME_PLACEHOLDERS.map(
		(token) => `\`${token}\` ${PLACEHOLDER_HELP[token].toLowerCase()}`,
	).join(" · ");

	return withoutPings(
		settingsScreen({
			id: GOODBYE_PANEL_ID,
			ownerId,
			category: "settings",
			title: "رسائل وداع",
			status,
			...(note !== undefined ? { note } : {}),
			rows: [
				{ label: "الرسالة", value: `>>> ${settings.message}`, action: { action: "edit", label: "تعديل" } },
				{
					label: "شكل الرسالة",
					value: STYLE_LABELS[settings.style],
					action: {
						action: "style",
						label: settings.style === "text" ? "استخدم رسالة مُصممة" : "استخدم رسالة واضحة",
						args: [settings.style === "text" ? "embed" : "text"],
					},
				},
				...(settings.channelId !== null && !settings.canSend
					? [{ label: "لا أستطيع أن أكتب هناك", value: "Let me send messages in that channel, or pick another." }]
					: []),
			],
			pickers: [
				{
					label: "نشرت في",
					hint: "حيث يذهب الوداع عندما يغادر أحد السيرفر.",
					control: row(
						channelSelect({
							id: customId(GOODBYE_PANEL_ID, "channel", ownerId),
							placeholder: "قناة وداع",
							...(settings.channelId === null ? {} : { defaultChannelIds: [settings.channelId] }),
						}),
					),
				},
			],
			actions: [{ action: "preview", label: "معاينة" }, switchAction(settings.enabled, settings.channelId !== null)],
			footer: `أصحاب المواقع: ${placeholders}لا أحد يتم إرساله لأن العضو غادر بالفعل.`,
		}),
	);
}
