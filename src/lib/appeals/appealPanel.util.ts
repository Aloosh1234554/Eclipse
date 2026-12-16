import { ButtonStyle } from "discord.js";
import { theme } from "@config/theme";
import { customId } from "@core/button";
import { type StoredAppeal } from "@database/repositories/appealRepository";
import { APPEAL_ID, APPEAL_SETTINGS_ID } from "@lib/appeals/appeals.constants";
import { button, channelSelect, option, row, select } from "@lib/discord/components.util";
import { container, containerMessage, divider, text } from "@lib/discord/containers.util";
import { type ContainerMessage, type ContainerPart } from "@lib/discord/discord.types";
import { blockquote, discordTime } from "@lib/format/format.util";
import { settingsScreen, statusDot, switchAction } from "@lib/settings/settingsScreen.util";
import { APPEAL_LIMITS, type AppealSettings } from "@testify/shared";

function statusLine(appeal: StoredAppeal): string {
	if (appeal.status === "open") return "🟡 **أنتظر** ليقرر شخص مع أعضاء الحظر.";

	const word = appeal.status === "accepted" ? "✅ **قبول** - تم رفع الحظر" : "❌ **Refused**";
	const by = appeal.decidedByName === null ? "" : ` by ${appeal.decidedByName}`;
	const when = appeal.decidedAt === null ? "" : ` ${discordTime(appeal.decidedAt, "R")}`;
	const line = `${word}${by}${when}`;

	return appeal.reason === "" ? line : `${line}\n${blockquote(appeal.reason)}`;
}

/** What staff are shown in the appeals channel; the buttons go once it is decided. */
export function appealPost(appeal: StoredAppeal): ContainerMessage {
	const parts: ContainerPart[] = [
		text(`##  ⁇ ️ نداء حظر
${blockquote(appeal.text)}`),
		text(`-# من <@${appeal.userId}> (${appeal.username}) · ${appeal.userId} · ${discordTime(appeal.createdAt, "R")}`),
		divider(),
		text(statusLine(appeal)),
	];

	if (appeal.status === "open") {
		parts.push(
			row(
				button({
					id: customId(APPEAL_ID, "accept", appeal.id),
					label: "اقبل و انزع الحظر",
					style: ButtonStyle.Success,
				}),
				button({ id: customId(APPEAL_ID, "refuse", appeal.id), label: "رفض", style: ButtonStyle.Danger }),
			),
		);
	}

	const accent = appeal.status === "accepted" ? theme.colours.success : theme.colours.error;
	return containerMessage(container(appeal.status === "open" ? { category: "moderation", parts } : { accent, parts }));
}

/** The direct message the person gets; they may share no server with the bot any more, so it often cannot arrive. */
export function appealDecisionText(appeal: StoredAppeal, guildName: string): string {
	const lines = [
		appeal.status === "accepted"
			? `⁇ ️ نداءك إلى **${guildName}** وقد تم قبولها، وتم رفع الحظر.`
			: `⁇ ️ نداءك إلى **${guildName}** تم رفضها.`,
	];
	if (appeal.reason !== "") lines.push(blockquote(appeal.reason));

	return lines.join("\n");
}

function cooldownLabel(days: number): string {
	return `${String(days)} بعد أيام من رفض`;
}

/** `/appeals`: the switch, the staff channel and the pause after a refusal, each applied on the press. */
export function appealSettingsPanel(settings: AppealSettings, ownerId: string, note?: string): ContainerMessage {
	const status = !settings.dashboard
		? `${statusDot(false)} - يتم كتابة الطلبات على لوحة التحكم الالكترونية، والتي لا تعمل بها هذه الآلية.`
		: settings.enabled
			? `${statusDot(true)} - يتم عرض الشروط على الموظفين في <#${settings.channelId ?? ""}>.`
			: settings.channelId === null
				? `${statusDot(false)} -اختر قناة أسفل، ثم تشغيلها.`
				: `${statusDot(false)} - لا يستطيع الأعضاء المحظورون الاعتراض بعد.`;

	return settingsScreen({
		id: APPEAL_SETTINGS_ID,
		ownerId,
		category: "moderation",
		title: "⁇ ️ استئنافات حظر",
		status,
		...(note !== undefined ? { note } : {}),
		rows: [
			{ label: "إنتظار قرار", value: String(settings.open) },
			...(settings.channelId !== null && !settings.canSend
				? [{ label: "لا أستطيع أن أكتب هناك", value: "Let me send messages in that channel, or pick another." }]
				: []),
		],
		pickers: [
			{
				label: "أظهرت إلى الموظفين في",
				hint: "كل نداء يتم نشره هنا، مع أزرار لقبولها أو رفضها.",
				control: row(
					channelSelect({
						id: customId(APPEAL_SETTINGS_ID, "channel", ownerId),
						placeholder: "قناة للنداءات",
						...(settings.channelId === null ? {} : { defaultChannelIds: [settings.channelId] }),
					}),
				),
			},
			{
				label: "بعد رفض",
				hint: "كم من الوقت ينتظر شخص ما قبل أن يتمكنوا من الاستئناف مرة أخرى.",
				control: row(
					select({
						id: customId(APPEAL_SETTINGS_ID, "cooldown", ownerId),
						options: APPEAL_LIMITS.cooldownChoices.map((days) =>
							option({
								label: cooldownLabel(days),
								value: String(days),
								selected: days === settings.cooldownDays,
							}),
						),
					}),
				),
			},
		],
		actions: [switchAction(settings.enabled, settings.channelId !== null && settings.dashboard)],
		footer:
			"عضو محظور يدخل إلى لوحة التحكم ويكتب نداء هناك، الموظفون مع أعضاء الحظر يقررون أو يرفضون ذلك، والقبول يرفع الحظر.",
	});
}
