import { ButtonStyle, PermissionFlagsBits } from "discord.js";
import { customId } from "@core/button";
import { defineCommand, inGuild } from "@core/command";
import { UserFacingError } from "@core/errors";
import { deleteAccount } from "@database/repositories/economyRepository";
import { button, reply, row, successEmbed, warningEmbed } from "@lib/discord";

export default defineCommand({
	name: "reset",
	description: "Resets economy or level data.",
	category: "economy",
	private: true,
	guildOnly: true,
	permissions: [PermissionFlagsBits.Administrator],
	subcommands: [
		{
			name: "user",
			description: "Wipe one member's economy account.",
			options: [{ name: "user", description: "Whose account to wipe.", type: "user", required: true }],
			async run(interaction) {
				const guild = inGuild(interaction);
				const target = interaction.options.getUser("user", true);

				const deleted = await deleteAccount(guild.id, target.id);
				if (!deleted) throw new UserFacingError(`${target.username} ليس لديه حساب هنا.`);

				await reply(interaction, { embeds: [successEmbed(`مُمَسَّح ${target}حساب الاقتصاد.`)] });
			},
		},
		{
			name: "server",
			description: "Wipe every economy account in this server.",
			async run(interaction) {
				await reply(interaction, {
					embeds: [
						warningEmbed("هذا سيقوم بحذف **كل** لا يوجد إبطال، تأكد أدناه."),
					],
					components: [
						row(
							button({
								id: customId("reset", "economy-yes", interaction.user.id),
								label: "حذف الكل",
								style: ButtonStyle.Danger,
							}),
							button({
								id: customId("reset", "economy-no", interaction.user.id),
								label: "إلغاء",
								style: ButtonStyle.Secondary,
							}),
						),
					],
				});
			},
		},
		{
			name: "levels",
			description: "Wipe every level in this server.",
			async run(interaction) {
				await reply(interaction, {
					embeds: [warningEmbed("هذا سوف يعيد تعيين **كل** مستوى عضو في هذا السيرفر تأكد أدناه.")],
					components: [
						row(
							button({
								id: customId("reset", "levels-yes", interaction.user.id),
								label: "إعادة تعيين جميع المستويات",
								style: ButtonStyle.Danger,
							}),
							button({
								id: customId("reset", "levels-no", interaction.user.id),
								label: "إلغاء",
								style: ButtonStyle.Secondary,
							}),
						),
					],
				});
			},
		},
	],
});
