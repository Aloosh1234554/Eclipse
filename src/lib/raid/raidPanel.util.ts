import { customId } from "@core/button";
import { channelSelect, roleSelect, row } from "@lib/discord/components.util";
import { withoutPings } from "@lib/discord/containers.util";
import { type ContainerMessage } from "@lib/discord/discord.types";
import { RAID_PANEL_ID } from "@lib/raid/raid.constants";
import { ageWords } from "@lib/raid/raidActions.util";
import { type ScreenRow, settingsScreen, statusDot, switchAction } from "@lib/settings/settingsScreen.util";
import { type RaidOverview, raidHasWork } from "@testify/shared";

function warnings(raid: RaidOverview): ScreenRow[] {
	const rows: ScreenRow[] = [];
	if (raid.minAccountAgeMinutes > 0 && !raid.canHold) {
		rows.push({ label: "تعذّر تقييد الأعضاء", value: "أحتاج إلى صلاحية الإشراف على الأعضاء (Moderate Members)." });
	}
	if (raid.alertChannelId !== null && !raid.canSend) {
		rows.push({
			label: "تعذّر إرسال التنبيهات",
			value: "اسمح لي بإرسال الرسائل في القناة أو اختر قناة أخرى.",
		});
	}
	if (!raid.canPing) {
		rows.push({
			label: "تعذّر تنبيه الرتبة",
			value: "اختر رتبة يمكن الإشارة إليها.",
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
		? `${statusDot(true)} أراقب الانضمامات الجديدة.`
		: raidHasWork(raid)
			? `${statusDot(false)} الحماية متوقفة.`
			: `${statusDot(false)} اختر قناة تنبيهات أو حدّد الحد الأدنى لعمر الحساب ثم فعّل الحماية.`;

	return withoutPings(
		settingsScreen({
			id: RAID_PANEL_ID,
			ownerId,
			category: "moderation",
			title: "🛡️ الحماية من الرايد (Anti-Raid)",
			status,
			...(note !== undefined ? { note } : {}),
			rows: [
				{
					label: "الحد الأدنى من عمر الحساب",
					value:
						raid.minAccountAgeMinutes === 0
							? "لا يوجد تقييد تلقائي."
							: `يُقيّد العضو عند الانضمام حتى يبلغ عمر حسابه **${ageWords(raid.minAccountAgeMinutes)}**. يصله السبب بالخاص.`,
					action: { action: "age", label: "تعديل" },
				},
				{
					label: "تنبيه الانضمام الجماعي",
					value:
						raid.alertChannelId === null
							? `اختر قناة للتنبيه عند رصد **${String(raid.spikeJoins)}** انضمامًا خلال ${ageWords(raid.spikeMinutes)}.`
							: `القناة <#${raid.alertChannelId}> عند رصد **${String(raid.spikeJoins)}** انضمامًا خلال ${ageWords(raid.spikeMinutes)}${raid.pingRoleId === null ? "" : ` مع تنبيه <@&${raid.pingRoleId}>`}.`,
					action: { action: "spike", label: "تعديل" },
				},
				...warnings(raid),
			],
			pickers: [
				{
					label: "قناة التنبيهات",
					hint: "اختر قناة خاصة بالمشرفين لتنبيهات الانضمام الجماعي والتقييد الفردي. اتركها فارغة لإيقاف التنبيهات.",
					control: row(
						channelSelect({
							id: customId(RAID_PANEL_ID, "channel", ownerId),
							placeholder: "اختر قناة",
							minValues: 0,
							...(raid.alertChannelId === null ? {} : { defaultChannelIds: [raid.alertChannelId] }),
						}),
					),
				},
				{
					label: "رتبة المشرفين",
					hint: "يشير تنبيه الانضمام الجماعي إلى هذه الرتبة فقط. اتركها فارغة لتجنّب المنشن.",
					control: row(
						roleSelect({
							id: customId(RAID_PANEL_ID, "role", ownerId),
							placeholder: "اختر رتبة اختيارية",
							minValues: 0,
							...(raid.pingRoleId === null ? {} : { defaultRoleIds: [raid.pingRoleId] }),
						}),
					),
				},
			],
			actions: [switchAction(raid.enabled, raidHasWork(raid))],
			footer: "لا طرد ولا حظر. استخدم `/unmute` لرفع التقييد مبكرًا. تُحسب الانضمامات في الذاكرة فقط.",
		}),
	);
}
