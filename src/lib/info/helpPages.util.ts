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
import { projectLinkRows } from "@lib/bot/projectLinks.util";
import { button, option, row, select, selectRow } from "@lib/discord/components.util";
import { embed } from "@lib/discord/embeds.util";
import { formatDuration, truncate } from "@lib/format/format.util";
import { HELP_HOME } from "@lib/info/info.constants";

export type Surface = "slash" | "prefix";

type Row = ActionRowBuilder<MessageActionRowComponentBuilder>;

const HELP_PAGE_SIZE = 6;
type HelpSource = Pick<TestifyClient, "commands" | "user" | "env">;
const groups: Partial<Record<Category, Category>> = {
	developer: "info",
	casino: "games",
	fun: "games",
	music: "games",
	economy: "games",
	giveaway: "community",
};
function groupOf(category: Category): Category {
	return groups[category] ?? category;
}
function groupName(key: Category): string {
	return (
		(
			{
				games: "الإضافات",
				info: "عام",
				community: "المجتمع والفعاليات",
				levelling: "المستويات والصدارة",
				settings: "إعدادات السيرفر",
				moderation: "الإشراف والحماية",
				tickets: "التذاكر",
			} as Partial<Record<Category, string>>
		)[key] ?? categoryLabel(key)
	);
}
function sectionOf(command: Command): Category {
	if (command.name === "leaderboard") return "levelling";
	if (command.name === "invites") return "community";
	return groupOf(command.category);
}
export function helpSource(client: TestifyClient, disabled: readonly string[]): HelpSource {
	return {
		user: client.user,
		env: client.env,
		commands: client.commands.filter(
			(c) => !disabled.includes(c.name) && !c.ownerOnly && !HIDDEN_CATEGORIES.includes(c.category),
		),
	};
}

function visibleCommands(client: HelpSource): Command[] {
	return [...client.commands.values()].filter((command) => !HIDDEN_CATEGORIES.includes(command.category));
}

function commandsInCategory(client: HelpSource, category: Category): Command[] {
	return visibleCommands(client)
		.filter((command) =>
			groupOf(category) !== category ? command.category === category : sectionOf(command) === category,
		)
		.sort((a, b) => a.name.localeCompare(b.name));
}

function populatedCategories(client: HelpSource): Category[] {
	const used = new Set(visibleCommands(client).map(sectionOf));
	return ALL_CATEGORIES.filter((category) => used.has(category));
}

export function pagesOf(client: HelpSource, category: Category): Command[][] {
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
export function helpHome(client: HelpSource, surface: Surface, prefix: string): EmbedBuilder {
	const featured = ["profile", "rank", "leaderboard", "user-info", "server-info", "ticket"].filter((name) =>
		client.commands.has(name),
	);
	const lead = surface === "slash" ? "/" : prefix;
	return embed({
		category: "info",
		title: "مركز مساعدة " + botName(),
		description: "اختر قسماً من القائمة أو اكتب `/help query:rank` للبحث عن أمر.",
		fields: [
			...(featured.length
				? [{ name: "وصول سريع", value: featured.map((name) => "`" + lead + name + "`").join("  ·  ") }]
				: []),
			{ name: "بادئة السيرفر", value: "`" + prefix + "`", inline: true },
			...dashboardField(client),
		],
	});
}

/** Only when the dashboard is actually running: a link to nothing is worse than no link. */
function dashboardField(client: HelpSource): { name: string; value: string }[] {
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
	client: HelpSource,
	category: Category,
	page: number,
	surface: Surface,
	prefix: string,
): EmbedBuilder {
	const pages = pagesOf(client, category);
	const current = Math.min(Math.max(0, page), pages.length - 1);

	return embed({
		category,
		title: `${categoryEmoji(category)} ${groupName(category)}`,
		description: `تصفّح أوامر قسم ${groupName(category)}.`,
		fields: (pages[current] ?? []).map((command) => {
			const subs = subcommandsOf(command);
			const aliases = [...(command.aliases ?? []), ...subs.flatMap((sub) => sub.aliases ?? [])];

			const lines = [`> ${command.description}`];

			if (subs.length > 0) {
				lines.push("", "**الأوامر الفرعية**");
				for (const sub of subs.slice(0, 3)) {
					lines.push(`> \`${usage(command, surface, prefix)} ${sub.name}\` — ${sub.description}`);
				}
				if (subs.length > 3) lines.push(`> وبقي ${subs.length - 3} أوامر أخرى.`);
			}

			if (surface === "prefix" && aliases.length > 0) {
				lines.push("", `**اختصارات** ${aliases.map((alias) => `\`${prefix}${alias}\``).join(", ")}`);
			}

			return { name: usage(command, surface, prefix), value: truncate(lines.join("\n"), 1_000), inline: false };
		}),
		footer: `${groupName(category)} • صفحة ${current + 1} من ${pages.length}`,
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

export function categoryMenu(client: HelpSource, surface: Surface, chosen: Category | null, ownerId: string): Row {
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
				label: groupName(category),
				description: `${String(commandsInCategory(client, category).length)} أمر`,
				value: category,
				emoji: categoryEmoji(category),
				selected: chosen !== null && category === groupOf(chosen),
			}),
		),
	];

	return selectRow(select({ id: customId("help", "pick", surface, ownerId), placeholder: "📚 اختر قسماً", options }));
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

export function helpLinks(): Row[] {
	return projectLinkRows();
}

export function resolveCategory(value: string): Category | null {
	return isCategory(value) ? value : (ALL_CATEGORIES.find((key) => categoryLabel(key) === value) ?? null);
}

export function resolveSurface(value: string | undefined): Surface {
	return value === "prefix" ? "prefix" : "slash";
}
