import { defineContextMenu } from "@core/contextMenu";
import { REPORT_MENU, reportDestination, reportForm } from "@lib/modmail";

export default defineContextMenu({
	name: "Report message",
	description: "يرسل رسالة، وما الخطب بها، إلى قناة البريد المودية للسيرفر.",
	type: "message",
	...REPORT_MENU,

	async run(interaction) {
		await reportDestination(interaction.guild, interaction.user.id, interaction.targetMessage);
		await interaction.showModal(reportForm(interaction.targetMessage, interaction.user.id));
	},
});
