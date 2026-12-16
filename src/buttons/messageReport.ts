import { MessageFlags } from "discord.js";
import { defineButton } from "@core/button";
import { checkContextMenu } from "@core/checks";
import { refusalEmbed, successEmbed } from "@lib/discord";
import { REPORT_FORM_ID, REPORT_MENU, sendReport } from "@lib/modmail";

export default defineButton({
	id: REPORT_FORM_ID,
	ownerOnly: true,

	async run(interaction, { client, args }) {
		if (!interaction.isModalSubmit() || !interaction.inCachedGuild()) return;
		const [channelId, messageId] = args;
		if (channelId === undefined || messageId === undefined) return;

		const refusal = await checkContextMenu(client, interaction, REPORT_MENU);
		if (refusal !== null) {
			await interaction.reply({ embeds: [refusalEmbed(refusal)], flags: MessageFlags.Ephemeral });
			return;
		}

		await sendReport(interaction.member, channelId, messageId, interaction.fields.getTextInputValue("reason").trim());
		await interaction.reply({
			embeds: [successEmbed("شكراً لك لقد تم إرسال الرسالة إلى المديرين و ما قلته عن ذلك.")],
			flags: MessageFlags.Ephemeral,
		});
	},
});
