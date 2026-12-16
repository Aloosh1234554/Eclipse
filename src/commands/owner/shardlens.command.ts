import { defineCommand } from "@core/command";
import { sendShardlensNow, shardlensStatus } from "@lib/bot";
import { embed, reply } from "@lib/discord";
import { discordTime, formatNumber } from "@lib/format";
import { type ShardlensFlush, type ShardlensState, type ShardlensStatus } from "@testify/shared";

const STATES: Record<ShardlensState, string> = {
	off: "لا شيء مرفق ولا شيء يرسل `SHARDLENS_MONGODB=true` لإدارة جمع في داخل البوت على قاعدة بيانات MongoDB، أو `SHARDLENS_URL` و `SHARDLENS_INGEST_KEY` لإرسالها إلى واحد تدير.",
	waiting: "ينتظرون أن يجيب المجمع الأحداث تنتظر في الذاكرة وتذهب بمجرد أن تفعل.",
	sending:
		"كل خمس ثواني يتم إرسال اسم من قام بإجراء كل أمر فقط بينما يكون المستحق في وضع التدقيق.",
};

export function shardlensEmbed(status: ShardlensStatus, note?: string) {
	const lines = [STATES[status.state]];
	if (note !== undefined) lines.unshift(note, "");
	if (status.collector !== null) {
		lines.push("", `لوحة التحكم: ${status.collector}${status.inBot ? ", on the machine the bot runs on" : ""}`);
	}

	const problem = status.lastProblem;
	return embed({
		category: "owner",
		title: "تحليلات شاردلينز",
		description: lines.join("\n"),
		fields:
			status.state === "off"
				? []
				: [
						{ name: "الوضع", value: status.mode ?? "Known once the collector answers", inline: true },
						{ name: "بانتظار الإرسال", value: formatNumber(status.queued), inline: true },
						{ name: "قيد المعالجة", value: formatNumber(status.waitingForResponse), inline: true },
						{ name: "مستبعد", value: formatNumber(status.dropped), inline: true },
						{ name: "إرسال فاشل", value: formatNumber(status.failedSends), inline: true },
						{
							name: "آخر مشكلة",
							value:
								problem === null
									? "لا شيء منذ أن بدأ البوت"
									: `\`${problem.name}\` ${discordTime(Date.parse(problem.at), "R")}`,
							inline: true,
						},
					],
	});
}

export function sendNote(flushed: ShardlensFlush): string {
	if (flushed.problem !== null) {
		return `لم يتمكن من إرسال (\`${flushed.problem}\`يحتفظ بالأحداث ويجرب مرة أخرى بمفرده.`;
	}
	if (flushed.sent === 0) return "لم يكن هناك شيء ينتظر إرسالها.";
	return "أرسل ما كان ينتظر.";
}

export default defineCommand({
	name: "shardlens",
	description: "Shows how the bot's Shardlens analytics are doing.",
	category: "owner",
	private: true,
	ownerOnly: true,
	subcommands: [
		{
			name: "status",
			description: "Shows whether analytics are on, where they go and what is waiting.",
			async run(interaction, client) {
				await reply(interaction, { embeds: [shardlensEmbed(shardlensStatus(client))] });
			},
		},
		{
			name: "send",
			description: "Sends what is waiting now rather than at the next five-second send.",
			async run(interaction, client) {
				await interaction.deferReply();
				const flushed = await sendShardlensNow(client);
				const status = flushed?.status ?? shardlensStatus(client);
				await reply(interaction, {
					embeds: [shardlensEmbed(status, flushed === null ? undefined : sendNote(flushed))],
				});
			},
		},
	],
});
