import { ButtonStyle } from "discord.js";
import { customId } from "@core/button";
import { defineCommand } from "@core/command";
import { button, reply, row } from "@lib/discord";
import { userInfoEmbed } from "@lib/info";

export default defineCommand({
	name: "user-info",
	description: "Shows information about a user.",
	category: "info",
	private: true,
	aliases: ["whois", "ui"],
	options: [{ name: "user", description: "The user to look up. Defaults to you.", type: "user" }],

	async run(interaction) {
		const target = interaction.options.getUser("user") ?? interaction.user;
		const member = interaction.guild ? await interaction.guild.members.fetch(target.id).catch(() => null) : null;

		await reply(interaction, {
			embeds: [userInfoEmbed(target, member)],
			components: [
				row(
					button({
						id: customId("userinfo", "info", target.id, interaction.user.id),
						label: "معلومات المستخدم",
						style: ButtonStyle.Primary,
						disabled: true,
					}),
					button({
						id: customId("userinfo", "avatar", target.id, interaction.user.id),
						label: "الصورة الشخصية",
						style: ButtonStyle.Secondary,
					}),
					button({
						id: customId("userinfo", "banner", target.id, interaction.user.id),
						label: "البانر",
						style: ButtonStyle.Secondary,
					}),
				),
			],
		});
	},
});
