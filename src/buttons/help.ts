import { instanceConfig } from "@config/instance";
import { defineButton } from "@core/button";
import { getCardDesign, disabledGlobally, disabledInGuild } from "@database/repositories/commandToggleRepository";
import { getPrefix } from "@database/repositories/prefixRepository";
import { canAttachCard, renderHeader } from "@lib/canvas";
import {
	categoryControls,
	categoryMenu,
	categoryPage,
	HELP_HOME,
	helpHome,
	helpSource,
	helpLinks,
	pagesOf,
	resolveCategory,
	resolveSurface,
} from "@lib/info";

export default defineButton({
	id: "help",
	ownerOnly: true,

	async run(interaction, context) {
		const { action, args } = context;
		const hidden = [
			...(await disabledGlobally()),
			...(interaction.guildId ? await disabledInGuild(interaction.guildId) : []),
		];
		const client = helpSource(context.client, hidden);
		const prefix = interaction.guildId === null ? instanceConfig().defaultPrefix : await getPrefix(interaction.guildId);
		const ownerId = args.at(-1) ?? interaction.user.id;

		if (action === "noop") return;

		if (action === "pick" && interaction.isStringSelectMenu()) {
			const surface = resolveSurface(args[0]);
			const chosen = interaction.values[0] ?? HELP_HOME;

			if (chosen === HELP_HOME) {
				const home = helpHome(client, surface, prefix);
				const header = canAttachCard(interaction)
					? await renderHeader(
							"مركز الأوامر",
							"اختر قسماً أو ابحث عن أمر بالاسم",
							await getCardDesign(interaction.guildId),
						)
					: null;
				if (header) home.setImage("attachment://eclipse.png");
				await interaction.update({
					attachments: [],
					files: header ? [header] : [],
					embeds: [home],
					components: [categoryMenu(client, surface, null, ownerId), ...helpLinks()],
				});
				return;
			}

			const category = resolveCategory(chosen);
			if (!category) return;

			await interaction.update({
				attachments: [],
				embeds: [categoryPage(client, category, 0, surface, prefix)],
				components: [
					categoryMenu(client, surface, category, ownerId),
					categoryControls(category, 0, pagesOf(client, category).length, surface, ownerId),
				],
			});
			return;
		}

		if ((action === "page" || action === "swap") && interaction.isButton()) {
			const surface = resolveSurface(args[0]);
			const category = resolveCategory(args[1] ?? "");
			if (!category) return;

			const pages = pagesOf(client, category);
			const page = Math.min(Math.max(0, Number.parseInt(args[2] ?? "0", 10) || 0), pages.length - 1);

			await interaction.update({
				attachments: [],
				embeds: [categoryPage(client, category, page, surface, prefix)],
				components: [
					categoryMenu(client, surface, category, ownerId),
					categoryControls(category, page, pages.length, surface, ownerId),
				],
			});
		}
	},
});
