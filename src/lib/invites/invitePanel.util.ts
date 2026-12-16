import { customId } from "@core/button";
import { type StoredStanding } from "@database/repositories/inviteRepository";
import { channelSelect, row } from "@lib/discord/components.util";
import { type ContainerMessage } from "@lib/discord/discord.types";
import { formatNumber } from "@lib/format/format.util";
import { INVITE_SETTINGS_ID } from "@lib/invites/invites.constants";
import { settingsScreen, statusDot, switchAction } from "@lib/settings/settingsScreen.util";
import { type InviteSettings } from "@testify/shared";

/** `/invites settings`: the switch and where each join is announced, applied on the press. */
export function inviteSettingsPanel(settings: InviteSettings, ownerId: string, note?: string): ContainerMessage {
	const status = !settings.canRead
		? `${statusDot(false)} - أحتاج إلى إذن إدارة السيرفر لمعرفة أي دعوة كل عضو يستخدم.`
		: settings.enabled
			? `${statusDot(true)} - يتم تسجيل دعوة كل عضو جديد${settings.logChannelId === null ? "." : `, and announced in <#${settings.logChannelId}>.`}`
			: `${statusDot(false)} - لا يتم تسجيل المشاركات.`;

	return settingsScreen({
		id: INVITE_SETTINGS_ID,
		ownerId,
		category: "community",
		title: "⁇  دعوة للتتبع",
		status,
		...(note !== undefined ? { note } : {}),
		rows:
			settings.logChannelId !== null && !settings.canSend
				? [{ label: "لا أستطيع أن أكتب هناك", value: "Let me send messages in that channel, or pick another." }]
				: [],
		pickers: [
			{
				label: "إعلان الانضمام",
				hint: "اختياري كل عضو يقول من كان مدعوة لا أحد يتم إرسالها.",
				control: row(
					channelSelect({
						id: customId(INVITE_SETTINGS_ID, "channel", ownerId),
						placeholder: "لا إعلانات",
						minValues: 0,
						...(settings.logChannelId === null ? {} : { defaultChannelIds: [settings.logChannelId] }),
					}),
				),
			},
		],
		actions: [switchAction(settings.enabled, settings.canRead)],
		footer: "يبدأ العد عند تشغيله؛ لا يتم احتساب الأعضاء الذين انضموا قبل ذلك.",
	});
}

/** One line per inviter on `/invites top`, ranked by the members who stayed. */
export function standingLines(top: readonly StoredStanding[]): string {
	if (top.length === 0) return "لم يحضر أحد بعد، بقدر ما رأيت.";

	return top
		.map(
			(standing, index) =>
				`**${String(index + 1)}.** <@${standing.inviterId}> — ${formatNumber(standing.joins - standing.left)} ما زلت هنا ${formatNumber(standing.left)} اليسار`,
		)
		.join("\n");
}
