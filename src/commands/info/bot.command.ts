import { arch, type as osType, cpus, freemem, platform, totalmem } from "node:os";
import { version as djsVersion } from "discord.js";
import { instanceConfig } from "@config/instance";
import { botName } from "@core/brand";
import { type TestifyClient } from "@core/client";
import { defineCommand, type CommandInput } from "@core/command";
import { projectLinkRows } from "@lib/bot";
import { embed, reply } from "@lib/discord";
import { discordTime, formatBytes, formatUptime } from "@lib/format";
import { reachFields } from "@lib/info";

async function showUptime(interaction: CommandInput, client: TestifyClient): Promise<void> {
	await reply(interaction, {
		embeds: [
			embed({
				category: "info",
				title: "مدة التشغيل",
				description: [
					`**مدة تشغيل البوت** ${formatUptime(client.startedAt)}`,
					`**الاتصال بديسكورد** ${client.uptime === null ? "غير متصل" : formatUptime(Date.now() - client.uptime)}`,
					`**بدأ التشغيل** ${discordTime(client.startedAt, "R")}`,
				].join("\n"),
			}),
		],
	});
}

async function showSpecs(interaction: CommandInput, client: TestifyClient): Promise<void> {
	const usage = process.memoryUsage();
	const cpu = cpus()[0];

	await reply(interaction, {
		embeds: [
			embed({
				category: "info",
				title: "مواصفات النظام وبيئة التشغيل",
				fields: [
					{ name: "المنصّة", value: `${osType()} (${platform()} ${arch()})`, inline: true },
					{ name: "المعالج", value: cpu?.model.trim() ?? "Unknown", inline: true },
					{ name: "الأنوية", value: String(cpus().length), inline: true },
					{ name: "الذاكرة المستخدمة", value: formatBytes(usage.heapUsed), inline: true },
					{ name: "RSS", value: formatBytes(usage.rss), inline: true },
					{
						name: "ذاكرة النظام",
						value: `${formatBytes(totalmem() - freemem())} / ${formatBytes(totalmem())}`,
						inline: true,
					},
					{ name: "Node.js", value: process.version, inline: true },
					{ name: "discord.js", value: `v${djsVersion}`, inline: true },
					{ name: "زمن الاستجابة", value: `${Math.max(0, Math.round(client.ws.ping))}ms`, inline: true },
				],
			}),
		],
	});
}

async function showInfo(interaction: CommandInput, client: TestifyClient): Promise<void> {
	await reply(interaction, {
		embeds: [
			embed({
				category: "info",
				title: `عن ${botName()}`,
				description: "مجتمعك في مدار واحد ✦ إدارة السيرفر، الترحيب، التذاكر، والمستويات مع Eclipse.",
				fields: [...reachFields(client), { name: "المطوّر", value: instanceConfig().developer, inline: true }],
				thumbnail: client.user?.displayAvatarURL(),
			}),
		],
		components: projectLinkRows(),
	});
}

export default defineCommand({
	name: "bot",
	description: "Information about the bot itself.",
	category: "info",
	private: true,
	subcommands: [
		{ name: "info", description: "General information about the bot.", run: showInfo },
		{ name: "uptime", description: "How long the bot has been running.", run: showUptime },
		{ name: "specs", description: "Hardware and runtime details.", run: showSpecs },
	],
});
