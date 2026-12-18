import { instanceConfig } from "@config/instance";
import { defineCommand } from "@core/command";
import { UserFacingError } from "@core/errors";
import { disabledGlobally, disabledInGuild, getCardDesign } from "@database/repositories/commandToggleRepository";
import { getPrefix } from "@database/repositories/prefixRepository";
import { canAttachCard, renderHeader } from "@lib/canvas";
import { reply } from "@lib/discord";
import {
	categoryControls,
	categoryMenu,
	categoryPage,
	commandPage,
	helpHome,
	helpSource,
	helpLinks,
	pagesOf,
	resolveCategory,
} from "@lib/info";

export default defineCommand({
	name: "help",
	description: "Everything the bot can do, category by category.",
	category: "info",
	private: true,
	aliases: ["commands", "h"],
	options: [{ name: "query", description: "A command or category name.", type: "string", autocomplete: true }],

	async run(interaction, client) {
		const hidden = [
			...(await disabledGlobally()),
			...(interaction.guildId ? await disabledInGuild(interaction.guildId) : []),
		];
		const catalogue = helpSource(client, hidden);
		const prefix = interaction.guild ? await getPrefix(interaction.guild.id) : instanceConfig().defaultPrefix;
		const query = interaction.options.getString("query")?.toLowerCase().trim();
		const surface = "slash";

		if (query !== undefined && query !== "") {
			const alias = client.aliases.get(query)?.split(" ")[0];
			const command = catalogue.commands.get(query) ?? catalogue.commands.get(alias ?? "");

			if (command) {
				await reply(interaction, { embeds: [commandPage(command, surface, prefix)] });
				return;
			}

			const category = resolveCategory(query);
			// A category whose every command is switched off on this bot is nothing to browse.
			const pages = category === null ? [] : pagesOf(catalogue, category).filter((page) => page.length > 0);
			if (category !== null && pages.length > 0) {
				await reply(interaction, {
					embeds: [categoryPage(catalogue, category, 0, surface, prefix)],
					components: [
						categoryMenu(catalogue, surface, category, interaction.user.id),
						categoryControls(category, 0, pages.length, surface, interaction.user.id),
					],
				});
				return;
			}

			throw new UserFacingError(`لم نجد «${query}». اكتب \`/help\` لعرض كل الأوامر.`);
		}

		await interaction.deferReply();
		const home = helpHome(catalogue, surface, prefix);
		const header = canAttachCard(interaction)
			? await renderHeader("مركز الأوامر", "اختر قسماً أو ابحث عن أمر بالاسم", await getCardDesign(interaction.guildId))
			: null;
		if (header) home.setImage("attachment://eclipse.png");
		await reply(interaction, {
			files: header ? [header] : [],
			embeds: [home],
			components: [categoryMenu(catalogue, surface, null, interaction.user.id), ...helpLinks()],
		});
	},

	async autocomplete(interaction, client) {
		const query = interaction.options.getFocused().toLowerCase();
		const hidden = [
			...(await disabledGlobally()),
			...(interaction.guildId ? await disabledInGuild(interaction.guildId) : []),
		];
		const names = [...helpSource(client, hidden).commands.keys()].filter((name) => name.includes(query)).slice(0, 25);
		await interaction.respond(names.map((name) => ({ name, value: name })));
	},
});
