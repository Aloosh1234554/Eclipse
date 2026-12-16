import { defineContextMenu } from "@core/contextMenu";
import { assertMenuTarget, WARN_MENU, warnForm } from "@lib/moderation";

export default defineContextMenu({
	name: "Warn",
	description: "تحذر عضو، مع السبب مدرج في نموذج، تماما كما `/warn create` -لا، لا.",
	type: "user",
	...WARN_MENU,

	async run(interaction) {
		const target = interaction.targetUser;
		assertMenuTarget(interaction.member, target, interaction.targetMember, interaction.client.user.id, false);
		await interaction.showModal(warnForm(target, interaction.user.id));
	},
});
