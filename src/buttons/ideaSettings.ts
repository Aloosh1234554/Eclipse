import { PermissionFlagsBits } from "discord.js";
import { defineButton } from "@core/button";
import { UserFacingError } from "@core/errors";
import { pickedChannelId } from "@lib/discord";
import { applyIdeaSettings, IDEA_SETTINGS_ID, ideaSettingsPanel, readIdeaSettings } from "@lib/ideas";
import { recordsSettings } from "@lib/settings";

export default recordsSettings(
	["ideas.update"],
	defineButton({
		id: IDEA_SETTINGS_ID,
		ownerOnly: true,

		async run(interaction, context) {
			const guild = interaction.guild;
			if (guild === null || !interaction.isMessageComponent()) return;

			if (interaction.memberPermissions?.has(PermissionFlagsBits.ManageGuild) !== true) {
				throw new UserFacingError("تحتاج إلى إذن إدارة السيرفر لتغيير لوحة الأفكار.");
			}

			const ownerId = interaction.user.id;

			if (context.action === "channel") {
				const channelId = await pickedChannelId(interaction, guild);
				if (channelId === null) return;

				const settings = await applyIdeaSettings(guild, { channelId }, ownerId);
				await interaction.update(ideaSettingsPanel(settings, ownerId, `سيتم نشر الأفكار في <#${channelId}>.`));
				return;
			}

			if (context.action === "toggle") {
				const current = await readIdeaSettings(guild);
				const settings = await applyIdeaSettings(guild, { enabled: !current.enabled }, ownerId);
				await interaction.update(
					ideaSettingsPanel(settings, ownerId, settings.enabled ? "لوحة الأفكار تعمل." : "لوح الأفكار غير موجود."),
				);
			}
		},
	}),
);
