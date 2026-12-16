import { PermissionFlagsBits } from "discord.js";
import { defineButton } from "@core/button";
import { UserFacingError } from "@core/errors";
import { pickedChannelId } from "@lib/discord";
import { applyModmailSettings, MODMAIL_SETTINGS_ID, modmailSettingsPanel, readModmailSettings } from "@lib/modmail";

export default defineButton({
	id: MODMAIL_SETTINGS_ID,
	ownerOnly: true,

	async run(interaction, context) {
		const guild = interaction.guild;
		if (guild === null || !interaction.isMessageComponent()) return;

		if (interaction.memberPermissions?.has(PermissionFlagsBits.ManageGuild) !== true) {
			throw new UserFacingError("تحتاج إلى إدارة السيرفر الإذن لتغيير البريد المود.");
		}

		const ownerId = interaction.user.id;
		const mentionsEveryRole = interaction.memberPermissions.has(PermissionFlagsBits.MentionEveryone);

		if (context.action === "channel") {
			const channelId = await pickedChannelId(interaction, guild);
			if (channelId === null) return;

			const settings = await applyModmailSettings(guild, { channelId }, ownerId, mentionsEveryRole);
			await interaction.update(modmailSettingsPanel(settings, ownerId, `سيتم صنع الأوتار <#${channelId}>.`));
			return;
		}

		if (context.action === "ping" && interaction.isRoleSelectMenu()) {
			const pingRoleId = interaction.values[0] ?? null;
			const settings = await applyModmailSettings(guild, { pingRoleId }, ownerId, mentionsEveryRole);
			const note =
				pingRoleId === null ? "لا أحد يُصَدّق عندما يفتح." : `<@&${pingRoleId}> يتم إرسالها عندما يفتح أحد.`;
			await interaction.update(modmailSettingsPanel(settings, ownerId, note));
			return;
		}

		if (context.action === "signed" && interaction.isStringSelectMenu()) {
			const anonymous = interaction.values[0] === "anonymous";
			const settings = await applyModmailSettings(guild, { anonymous }, ownerId, mentionsEveryRole);
			const note = anonymous ? "الردود توقيع كموظفي السيرفر." : "الردود موقعة مع كل اسم.";
			await interaction.update(modmailSettingsPanel(settings, ownerId, note));
			return;
		}

		if (context.action === "toggle") {
			const current = await readModmailSettings(guild);
			const settings = await applyModmailSettings(guild, { enabled: !current.enabled }, ownerId, mentionsEveryRole);
			await interaction.update(
				modmailSettingsPanel(settings, ownerId, settings.enabled ? "البريد المتغير يعمل." : "البريد المتغير غير يعمل."),
			);
		}
	},
});
