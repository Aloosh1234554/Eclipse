import { defineContextMenu } from "@core/contextMenu";
import { assertMenuTarget, TIMEOUT_MENU, timeoutForm } from "@lib/moderation";

export default defineContextMenu({
	name: "Time out",
	description: "ضرب عضو خارج طالما هو مدرج في شكل، تماما كما `/mute` -لا، لا.",
	type: "user",
	...TIMEOUT_MENU,

	async run(interaction) {
		const target = interaction.targetUser;
		assertMenuTarget(interaction.member, target, interaction.targetMember, interaction.client.user.id, true);
		await interaction.showModal(timeoutForm(target, interaction.user.id));
	},
});
