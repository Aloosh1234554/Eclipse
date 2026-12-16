import { customId } from "@core/button";
import { BIRTHDAY_PANEL_ID } from "@lib/birthdays/birthdays.constants";
import { channelSelect, row } from "@lib/discord/components.util";
import { withoutPings } from "@lib/discord/containers.util";
import { type ContainerMessage } from "@lib/discord/discord.types";
import { settingsScreen, statusDot, switchAction } from "@lib/settings/settingsScreen.util";
import { type BirthdaySettings } from "@testify/shared";

export function birthdaySettingsPanel(
	settings: BirthdaySettings,
	shared: number,
	ownerId: string,
	note?: string,
): ContainerMessage & { allowedMentions: { parse: [] } } {
	const status = settings.enabled
		? `${statusDot(true)} - عيد ميلاد يتم نشره في <#${settings.channelId ?? ""}> في اليوم.`
		: settings.channelId === null
			? `${statusDot(false)} -اختر قناة أسفل، ثم تشغيلها.`
			: `${statusDot(false)} - لا يوجد أي عيد ميلاد تم نشر بعد.`;

	return withoutPings(
		settingsScreen({
			id: BIRTHDAY_PANEL_ID,
			ownerId,
			category: "settings",
			title: "⁇  عيد ميلاد",
			status,
			...(note !== undefined ? { note } : {}),
			rows: [
				{ label: "الرسالة", value: `>>> ${settings.message}`, action: { action: "edit", label: "تعديل" } },
				{
					label: "مشتركة مع هذا السيرفر",
					value: `${String(shared)} ${shared === 1 ? "member" : "members"}, each by running \`/birthday set\` here.`,
				},
				...(settings.channelId !== null && !settings.canSend
					? [{ label: "لا أستطيع أن أكتب هناك", value: "Let me send messages in that channel, or pick another." }]
					: []),
			],
			pickers: [
				{
					label: "نشرت في",
					hint: "حيث يتم نشر عيد ميلاد، في اليوم، في UTC.",
					control: row(
						channelSelect({
							id: customId(BIRTHDAY_PANEL_ID, "channel", ownerId),
							placeholder: "قناة عيد ميلاد",
							...(settings.channelId === null ? {} : { defaultChannelIds: [settings.channelId] }),
						}),
					),
				},
			],
			actions: [switchAction(settings.enabled, settings.channelId !== null)],
			footer:
				"أصحاب المواقع: `{user}` يذكرهم `{username}` أسماءهم `{server}` فقط العضو يتم تذكيره، ولا عمرهم أبداً، وهو ما لا يتم حفظه.",
		}),
	);
}
