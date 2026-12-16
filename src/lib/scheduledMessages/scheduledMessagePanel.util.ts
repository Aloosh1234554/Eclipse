import { ButtonStyle } from "discord.js";
import { customId } from "@core/button";
import { channelSelect, option, row, select } from "@lib/discord/components.util";
import { container, containerMessage, divider, text, withoutPings } from "@lib/discord/containers.util";
import { type ContainerMessage, type ContainerPart } from "@lib/discord/discord.types";
import { discordTime, escapeMarkdown, truncate } from "@lib/format/format.util";
import { SCHEDULE_PANEL_ID } from "@lib/scheduledMessages/scheduledMessages.constants";
import { REPEAT_LABELS } from "@lib/scheduledMessages/scheduledMessages.util";
import { settingsScreen, type ScreenAction, type ScreenRow } from "@lib/settings/settingsScreen.util";
import { SCHEDULE_LIMITS, type ScheduledMessage } from "@testify/shared";

type QuietPanel = ContainerMessage & { allowedMentions: { parse: [] } };

const flat = (value: string): string => value.replace(/\s+/g, " ");

/** A select option cannot show a timestamp, so it is written out in UTC there and nowhere else. */
function utc(iso: string): string {
	return `${iso.slice(0, 10)} ${iso.slice(11, 16)} UTC`;
}

function when(iso: string): string {
	const at = new Date(iso);
	return `${discordTime(at, "f")} (${discordTime(at, "R")})`;
}

/** Every scheduled message in the server, soonest first, picked from one menu. */
export function scheduleHub(messages: readonly ScheduledMessage[], ownerId: string, note?: string): QuietPanel {
	const parts: ContainerPart[] = [
		text(
			`##  ⁇  رسائل مخططة
${messages.length === 0
					? "None yet. Use `/schedule add` to post a message later, once or every day or week."
					: `${String(messages.length)} of ${String(SCHEDULE_LIMITS.maxPerGuild)}.`}`,
		),
	];
	if (note !== undefined) parts.push(text(`-# ${note}`));

	if (messages.length > 0) {
		parts.push(
			divider(),
			text(
				messages
					.map(
						(entry, index) =>
							`${String(index + 1)}. <#${entry.channelId}> · ${when(entry.nextAt)} · ${REPEAT_LABELS[entry.repeat]}\n` +
							`-# ${escapeMarkdown(truncate(flat(entry.message), 80))}`,
					)
					.join("\n"),
			),
			row(
				select({
					id: customId(SCHEDULE_PANEL_ID, "open", ownerId),
					placeholder: "اختر واحداً لتغيير أو حذف..",
					options: messages.map((entry) =>
						option({
							label: truncate(flat(entry.message), 100),
							value: entry.id,
							description: `${REPEAT_LABELS[entry.repeat]} · next ${utc(entry.nextAt)}`,
						}),
					),
				}),
			),
		);
	}

	parts.push(text("-# كل تحرير لا يضع أي شخص، لذلك يتم عرض ذكر في ذلك ولكن لا أحد يتم إخطاره."));

	return withoutPings(containerMessage(container({ category: "settings", parts })));
}

interface ScheduleEditorState {
	schedule: ScheduledMessage;
	note?: string;
	confirmingDelete?: boolean;
}

/** One scheduled message: where, when, how often and what it says, each applied on the press. */
export function scheduleEditor(state: ScheduleEditorState, ownerId: string): QuietPanel {
	const { schedule } = state;
	const args = [schedule.id];

	const rows: ScreenRow[] = [
		{ label: "المقال التالي", value: when(schedule.nextAt), action: { action: "time", label: "تغيير", args } },
		{
			label: "التكرار",
			value: REPEAT_LABELS[schedule.repeat],
			action: { action: "repeat", label: "تغيير", args },
		},
		{ label: "الرسالة", value: truncate(schedule.message, 1_000), action: { action: "edit", label: "تعديل", args } },
	];
	if (!schedule.canSend) {
		rows.push({
			label: "⁇ ️ لا يمكن نشر",
			value: `I cannot post in <#${schedule.channelId}>, so this will be skipped. Give me Send Messages there, or move it.`,
		});
	}

	const actions: ScreenAction[] = state.confirmingDelete
		? [
				{ action: "delete-yes", label: "إزالة", style: ButtonStyle.Danger, args },
				{ action: "delete-no", label: "إحتفظ بها", args },
			]
		: [
				{ action: "delete", label: "حذف", style: ButtonStyle.Danger, args },
				{ action: "hub", label: "جميع الرسائل المجدولة" },
			];

	return withoutPings(
		settingsScreen({
			id: SCHEDULE_PANEL_ID,
			ownerId,
			category: "settings",
			title: "رسالة مخططة",
			status: state.confirmingDelete
				? "إزالة هذه الرسالة المجدولة؟"
				: `المشاركات في <#${schedule.channelId}>كل تغيير ينطبق في اللحظة التي تقوم بها.`,
			...(state.note !== undefined ? { note: state.note } : {}),
			rows,
			pickers: [
				{
					label: "نشرت في",
					control: row(
						channelSelect({
							id: customId(SCHEDULE_PANEL_ID, "channel", schedule.id, ownerId),
							placeholder: "القناة لنشر في..",
							defaultChannelIds: [schedule.channelId],
						}),
					),
				},
			],
			actions,
		}),
	);
}
