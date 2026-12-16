import {
	type ActionRowBuilder,
	ButtonStyle,
	type EmbedBuilder,
	type MessageActionRowComponentBuilder,
} from "discord.js";
import {
	ALL_CATEGORIES,
	type Category,
	categoryEmoji,
	categoryLabel,
	HIDDEN_CATEGORIES,
	isCategory,
} from "@config/categories";
import { theme } from "@config/theme";
import { botName } from "@core/brand";
import { customId } from "@core/button";
import { type TestifyClient } from "@core/client";
import { type Command, subcommandsOf } from "@core/command";
import { dashboardUrl } from "@lib/bot/dashboard.util";
import { projectLinkButtons } from "@lib/bot/projectLinks.util";
import { button, option, row, select, selectRow } from "@lib/discord/components.util";
import { embed } from "@lib/discord/embeds.util";
import { formatDuration, truncate } from "@lib/format/format.util";
import { HELP_HOME } from "@lib/info/info.constants";

export type Surface = "slash" | "prefix";

type Row = ActionRowBuilder<MessageActionRowComponentBuilder>;

const HELP_PAGE_SIZE = 6;

function visibleCommands(client: TestifyClient): Command[] {
	return [...client.commands.values()].filter((command) => !HIDDEN_CATEGORIES.includes(command.category));
}

function commandsInCategory(client: TestifyClient, category: Category): Command[] {
	return visibleCommands(client)
		.filter((command) => command.category === category)
		.sort((a, b) => a.name.localeCompare(b.name));
}

function populatedCategories(client: TestifyClient): Category[] {
	const used = new Set(visibleCommands(client).map((command) => command.category));
	return ALL_CATEGORIES.filter((category) => used.has(category));
}

export function pagesOf(client: TestifyClient, category: Category): Command[][] {
	const commands = commandsInCategory(client, category);
	const pages: Command[][] = [];

	for (let start = 0; start < commands.length; start += HELP_PAGE_SIZE) {
		pages.push(commands.slice(start, start + HELP_PAGE_SIZE));
	}

	return pages.length > 0 ? pages : [[]];
}

function usage(command: Command, surface: Surface, prefix: string): string {
	return surface === "slash" ? `/${command.name}` : `${prefix}${command.name}`;
}

/** The front page: what the bot is, how many commands, and where to get help. */
export function helpHome(client: TestifyClient, surface: Surface, prefix: string): EmbedBuilder {
	const categories = populatedCategories(client);
	const visible = visibleCommands(client);
	const subcommands = visible.reduce((count, command) => count + subcommandsOf(command).length, 0);

	return embed({
		category: "info",
		title: `مركز مساعدة ${botName()}`,
		description: [
			`استخدم أوامر \`/\` أو اكتب البادئة \`${prefix}\` قبل اسم الأمر.`,
			"",
			"اختر قسماً من القائمة لعرض أوامره.",
		].join("\n"),
		thumbnail: client.user?.displayAvatarURL(),
		fields: [
			{
				name: "📊 الأوامر",
				value: `> **${visible.length}** أمر و**${subcommands}** أمر فرعي ضمن **${categories.length}** قسم.`,
			},
			{
				name: "🔤 بادئة السيرفر",
				value: `> \`${prefix}\` — غيّرها عبر \`/prefix\` أو أشِر إلى البوت مباشرة.`,
			},
			{
				name: "📂 الأقسام",
				value: `> ${categories.map((category) => `${categoryEmoji(category)} **${categoryLabel(category)}**`).join(" • ")}`,
			},
			...dashboardField(client),
			{ name: "💬 تواصل معنا", value: "> للاقتراحات استخدم `/suggest` وللمشكلات `/bug-report`." },
		],
		footer: `أوامر ${surface === "slash" ? "السلاش" : "البادئة"}`,
	});
}

/** Only when the dashboard is actually running: a link to nothing is worse than no link. */
function dashboardField(client: TestifyClient): { name: string; value: string }[] {
	const url = dashboardUrl(client.env);
	if (url === null) return [];

	return [
		{
			name: "🖥️ لوحة التحكم",
			value: `> سجّل دخولك بحساب ديسكورد واختر سيرفرك من ${url}`,
		},
	];
}

export function categoryPage(
	client: TestifyClient,
	category: Category,
	page: number,
	surface: Surface,
	prefix: string,
): EmbedBuilder {
	const pages = pagesOf(client, category);
	const current = Math.min(Math.max(0, page), pages.length - 1);

	return embed({
		category,
		title: `${categoryEmoji(category)} ${categoryLabel(category)}`,
		description: `تصفّح أوامر قسم ${categoryLabel(category)}.`,
		fields: (pages[current] ?? []).map((command) => {
			const subs = subcommandsOf(command);
			const aliases = [...(command.aliases ?? []), ...subs.flatMap((sub) => sub.aliases ?? [])];

			const lines = [`> ${command.description}`];

			if (subs.length > 0) {
				lines.push("", "**الأوامر الفرعية**");
				for (const sub of subs.slice(0, 10)) {
					lines.push(`> \`${usage(command, surface, prefix)} ${sub.name}\` — ${sub.description}`);
				}
				if (subs.length > 10) lines.push(`> وبقي ${subs.length - 10} أوامر أخرى.`);
			}

			if (surface === "prefix" && aliases.length > 0) {
				lines.push("", `**اختصارات** ${aliases.map((alias) => `\`${prefix}${alias}\``).join(", ")}`);
			}

			return { name: usage(command, surface, prefix), value: truncate(lines.join("\n"), 1_000), inline: false };
		}),
		footer: `${categoryLabel(category)} • صفحة ${current + 1} من ${pages.length}`,
	});
}

export function commandPage(command: Command, surface: Surface, prefix: string): EmbedBuilder {
	const subs = subcommandsOf(command);

	return embed({
		category: command.category,
		title: usage(command, surface, prefix),
		description: command.description,
		fields: [
			{ name: "القسم", value: categoryLabel(command.category), inline: true },
			{ name: "الاستخدام", value: `\`/${command.name}\` أو \`${prefix}${command.name}\``, inline: true },
			...(command.cooldown !== undefined
				? [{ name: "الانتظار", value: formatDuration(command.cooldown), inline: true }]
				: []),
			...(command.aliases?.length
				? [{ name: "الاختصارات", value: command.aliases.map((alias) => `\`${prefix}${alias}\``).join(", ") }]
				: []),
			...(command.options?.length
				? [
						{
							name: "الخيارات",
							value: command.options
								.map((o) => `\`${o.name}\`${o.required === true ? " (مطلوب)" : ""} — ${o.description}`)
								.join("\n"),
						},
					]
				: []),
			...(subs.length > 0
				? [
						{
							name: "الأوامر الفرعية",
							value: truncate(subs.map((sub) => `\`${sub.name}\` — ${sub.description}`).join("\n"), 1_000),
						},
					]
				: []),
		],
	});
}

export function categoryMenu(client: TestifyClient, surface: Surface, chosen: Category | null, ownerId: string): Row {
	const options = [
		option({
			label: "مركز المساعدة",
			description: "العودة إلى الصفحة الرئيسية.",
			value: HELP_HOME,
			emoji: "📚",
			selected: chosen === null,
		}),
		...populatedCategories(client).map((category) =>
			option({
				label: categoryLabel(category),
				description: `${String(commandsInCategory(client, category).length)} أمر`,
				value: category,
				emoji: categoryEmoji(category),
				selected: category === chosen,
			}),
		),
	];

	return selectRow(
		select({ id: customId("help", "pick", surface, ownerId), placeholder: "📚 اختر قسماً", options }),
	);
}

export function categoryControls(
	category: Category,
	page: number,
	totalPages: number,
	surface: Surface,
	ownerId: string,
): Row {
	const other: Surface = surface === "slash" ? "prefix" : "slash";

	return row(
		button({
			// The slot keeps Previous and Next apart when both clamp to the same page, as on a one-page category.
			id: customId("help", "page", surface, category, Math.max(0, page - 1), "prev", ownerId),
			emoji: theme.emoji.previous,
			disabled: page <= 0,
		}),
		button({
			id: customId("help", "noop", surface, category, page, ownerId),
			label: `${page + 1} / ${totalPages}`,
			disabled: true,
		}),
		button({
			id: customId("help", "page", surface, category, Math.min(totalPages - 1, page + 1), "next", ownerId),
			emoji: theme.emoji.next,
			disabled: page >= totalPages - 1,
		}),
		button({
			id: customId("help", "swap", other, category, page, ownerId),
			label: other === "slash" ? "أوامر السلاش" : "أوامر البادئة",
			style: ButtonStyle.Primary,
		}),
	);
}

export function helpLinks(): Row {
	return row(...projectLinkButtons());
}

export function resolveCategory(value: string): Category | null {
	return isCategory(value) ? value : ALL_CATEGORIES.find((key) => categoryLabel(key) === value) ?? null;
}

export function resolveSurface(value: string | undefined): Surface {
	return value === "prefix" ? "prefix" : "slash";
}
