import { ButtonStyle } from "discord.js";
import { customId, defineButton } from "@core/button";
import { UserFacingError } from "@core/errors";
import { canAttachCard } from "@lib/canvas";
import { button, row } from "@lib/discord";
import { avatarEmbed, bannerEmbed, memberCardMessage } from "@lib/info";

export default defineButton({
	id: "userinfo",
	ownerOnly: true,

	async run(interaction, context) {
		if (!interaction.isButton()) return;

		const [targetId, ownerId = interaction.user.id] = context.args;
		if (targetId === undefined) throw new UserFacingError("هذا الزر لم يعد صالحاً.");

		await interaction.deferUpdate();
		const target = await context.client.users.fetch(targetId).catch(() => null);
		if (!target) throw new UserFacingError("لم أعد أجد ذلك المستخدم بعد الآن.");

		const member = interaction.guild ? await interaction.guild.members.fetch(targetId).catch(() => null) : null;

		const controls = row(
			button({
				id: customId("userinfo", "avatar", targetId, ownerId),
				label: "الصورة الشخصية",
				style: ButtonStyle.Primary,
				disabled: context.action === "avatar",
			}),
			button({
				id: customId("userinfo", "banner", targetId, ownerId),
				label: "البانر",
				style: ButtonStyle.Secondary,
				disabled: context.action === "banner",
			}),
			button({
				id: customId("userinfo", "info", targetId, ownerId),
				label: "معلومات المستخدم",
				style: ButtonStyle.Secondary,
				disabled: context.action === "info",
			}),
		);

		const payload =
			context.action === "info"
				? await memberCardMessage(target, member, interaction.guildId, canAttachCard(interaction))
				: { embeds: [context.action === "banner" ? await bannerEmbed(target) : avatarEmbed(target)] };
		await interaction.editReply({ ...payload, attachments: [], components: [controls] });
	},
});
