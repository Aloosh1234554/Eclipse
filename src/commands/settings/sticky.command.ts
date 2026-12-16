import { PermissionFlagsBits } from "discord.js";
import { defineCommand, inGuild, textChannelOption } from "@core/command";
import { UserFacingError } from "@core/errors";
import { readerLanguage } from "@core/language";
import { listSticky, removeSticky, setSticky } from "@database/repositories/stickyRepository";
import { embed, reply, requirePostable, successEmbed } from "@lib/discord";
import { truncate } from "@lib/format";

export default defineCommand({
	name: "sticky-message",
	description: "Keeps a message pinned to the bottom of a channel.",
	category: "settings",
	private: true,
	guildOnly: true,
	permissions: [PermissionFlagsBits.ManageGuild],
	botPermissions: [PermissionFlagsBits.SendMessages, PermissionFlagsBits.ManageMessages],
	subcommands: [
		{
			name: "setup",
			description: "Set the sticky message for a channel.",
			options: [
				{
					name: "channel",
					description: "The channel to stick the message in.",
					type: "channel",
					required: true,
				},
				{
					name: "message",
					description: "The message to keep visible.",
					type: "string",
					required: true,
					maxLength: 1_500,
				},
				{
					name: "cap",
					description: "How many messages before it reposts (1-50).",
					type: "integer",
					required: true,
					min: 1,
					max: 50,
				},
			],
			async run(interaction) {
				const guild = inGuild(interaction);
				const channel = textChannelOption(interaction, "channel");
				if (!channel?.isTextBased() || !channel.isSendable()) {
					throw new UserFacingError("اختر قناة نصية يمكنني إرسال الرسائل إليها.");
				}
				requirePostable(channel, readerLanguage(interaction), [PermissionFlagsBits.EmbedLinks]);

				const message = interaction.options.getString("message", true);
				await setSticky(guild.id, channel.id, message, interaction.options.getInteger("cap", true));

				await reply(interaction, { embeds: [successEmbed(`رسالة ملصقة محددة ${channel}.`)] });
			},
		},
		{
			name: "disable",
			description: "Remove the sticky message from a channel.",
			options: [
				{
					name: "channel",
					description: "The channel to clear.",
					type: "channel",
					required: true,
				},
			],
			async run(interaction) {
				const guild = inGuild(interaction);
				const channel = textChannelOption(interaction, "channel");
				if (!channel) throw new UserFacingError("لم أستطع العثور على القناة.");

				const removed = await removeSticky(guild.id, channel.id);
				if (!removed) throw new UserFacingError("لا يوجد رسالة ملصقة في تلك القناة.");

				await reply(interaction, { embeds: [successEmbed(`تم إزالة الرسالة الملصقة من ${channel}.`)] });
			},
		},
		{
			name: "check",
			description: "List the active sticky messages.",
			async run(interaction) {
				const guild = inGuild(interaction);
				const all = await listSticky(guild.id);

				await reply(interaction, {
					embeds: [
						embed({
							category: "settings",
							title: `رسائل ملصقة (${all.length})`,
							description:
								all
									.map(
										(entry) => `<#${entry.channelId}> - كل ${entry.cap} الرسائل
> ${truncate(entry.message, 80)}`,
									)
									.join("\n\n") || "None configured.",
						}),
					],
				});
			},
		},
	],
});
