import { customId } from "@core/button";
import { channelSelect, roleSelect, row } from "@lib/discord/components.util";
import { withoutPings } from "@lib/discord/containers.util";
import { type ContainerMessage } from "@lib/discord/discord.types";
import { RAID_PANEL_ID } from "@lib/raid/raid.constants";
import { ageWords } from "@lib/raid/raidActions.util";
import { type ScreenRow, settingsScreen, statusDot, switchAction } from "@lib/settings/settingsScreen.util";
import { type RaidOverview, raidHasWork } from "@testify/shared";

const minutes = (count: number): string => (count === 1 ? "minute" : `${String(count)} minutes`);

function warnings(raid: RaidOverview): ScreenRow[] {
	const rows: ScreenRow[] = [];
	if (raid.minAccountAgeMinutes > 0 && !raid.canHold) {
		rows.push({ label: "لا أستطيع إيقاف أي شخص", value: "Give me the Moderate Members permission." });
	}
	if (raid.alertChannelId !== null && !raid.canSend) {
		rows.push({
			label: "لا أستطيع نشر تحذيرات هناك",
			value: "Let me send messages in that channel, or pick another.",
		});
	}
	if (!raid.canPing) {
		rows.push({
			label: "⁇ ️ لن يتم إعطاء هذا الدور",
			value: "Make it mentionable, or give me Mention Everyone.",
		});
	}
	return rows;
}

export function raidPanel(
	raid: RaidOverview,
	ownerId: string,
	note?: string,
): ContainerMessage & { allowedMentions: { parse: [] } } {
	const status = raid.enabled
		? `${statusDot(true)} -المشاركات الجديدة تُراقب.`
		: raidHasWork(raid)
			? `${statusDot(false)} - لا شيء يُراقب حتى الآن.`
			: `${statusDot(false)} - تحديد الحد الأدنى من عمر الحساب أو اختيار قناة التحذير، ثم تشغيله.`;

	return withoutPings(
		settingsScreen({
			id: RAID_PANEL_ID,
			ownerId,
			category: "moderation",
			title: "⁇ ️ حماية من الغارات",
			status,
			...(note !== undefined ? { note } : {}),
			rows: [
				{
					label: "الحد الأدنى من عمر الحساب",
					value:
						raid.minAccountAgeMinutes === 0
							? "لا أحد يُحتجز."
							: `الحسابات الجديدة **${ageWords(raid.minAccountAgeMinutes)}** يتم توقيتهم حتى يبلغوا سن كافية، ويقول لهم لماذا.`,
					action: { action: "age", label: "تعديل" },
				},
				{
					label: "إنذارات",
					value:
						raid.alertChannelId === null
							? `اختر قناة أدناه لتخبرك متى **${String(raid.spikeJoins)}** المشاركة في ${minutes(raid.spikeMinutes)}.`
							: `نشرت في <#${raid.alertChannelId}> عندما **${String(raid.spikeJoins)}** المشاركة في ${minutes(raid.spikeMinutes)}${raid.pingRoleId === null ? "" : `, pinging <@&${raid.pingRoleId}>`}.`,
					action: { action: "spike", label: "تعديل" },
				},
				...warnings(raid),
			],
			pickers: [
				{
					label: "التنبيهات تذهب إلى",
					hint: "حيث يتم الإبلاغ عن ارتفاع في كل حساب تمتلكه، اتركها فارغة دون تحذيرات.",
					control: row(
						channelSelect({
							id: customId(RAID_PANEL_ID, "channel", ownerId),
							placeholder: "قناة للإشعارات",
							minValues: 0,
							...(raid.alertChannelId === null ? {} : { defaultChannelIds: [raid.alertChannelId] }),
						}),
					),
				},
				{
					label: "-أصطحب على عقدة",
					hint: "الشيء الوحيد الذي يُطرحه الإخطار هو تركها فارغة للاستدعاء أحد.",
					control: row(
						roleSelect({
							id: customId(RAID_PANEL_ID, "role", ownerId),
							placeholder: "دور الموظفين لـ..",
							minValues: 0,
							...(raid.pingRoleId === null ? {} : { defaultRoleIds: [raid.pingRoleId] }),
						}),
					),
				},
			],
			actions: [switchAction(raid.enabled, raidHasWork(raid))],
			footer:
				"لا شيء هنا يرمي أو يحظر `/unmute`المفاصل تم احتسابها في الذاكرة ولا تخزنها أبداً.",
		}),
	);
}
