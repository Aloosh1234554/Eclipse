import { DiscordAPIError, MessageFlags, RESTJSONErrorCodes } from "discord.js";
import { LIMITS } from "@config/constants";
import { defineButton } from "@core/button";
import { UserFacingError } from "@core/errors";
import { findDirectMessage } from "@database/repositories/profileRepository";
import { DM_LOG_ID, dmLogMessage, dmLogRow, loggedUser } from "@lib/bot";
import { modalForm } from "@lib/discord";
import { escapeMarkdown, truncate } from "@lib/format";
import { userInfoEmbed } from "@lib/info";

export default defineButton({
	id: DM_LOG_ID,

	async run(interaction, context) {
		const { client } = context;
		// Reply speaks as the bot, so only the people who own it may use any of these.
		if (!client.isOwner(interaction.user.id)) throw new UserFacingError("فقط مالك البوت يمكنهم استخدام هذه.");

		const [authorId] = context.args;
		if (authorId === undefined) throw new UserFacingError("هذا الزر لم يعد صالحاً.");
		const author = await client.users.fetch(authorId).catch(() => null);
		if (author === null) throw new UserFacingError("لم أعد أجد ذلك المستخدم بعد الآن.");

		switch (context.action) {
			case "info":
				if (!interaction.isButton()) return;
				await interaction.update({ embeds: [userInfoEmbed(author, null)], components: dmLogRow(authorId, "user") });
				return;

			case "back": {
				if (!interaction.isButton()) return;
				const dm = await findDirectMessage(interaction.message.id);
				if (dm === null) throw new UserFacingError("لم أعد أكتب هذه الرسالة.");
				await interaction.update(
					dmLogMessage(loggedUser(author), {
						content: dm.content,
						sentAt: dm.createdAt,
						attachmentUrls: dm.attachmentUrls,
					}),
				);
				return;
			}

			case "reply":
				if (!interaction.isButton()) return;
				await interaction.showModal(
					modalForm({
						id: DM_LOG_ID,
						action: "send",
						args: [authorId],
						title: `الإجابة ${author.globalName ?? author.username}`,
						fields: [{ id: "text", label: "ردك، أرسلت كبوت", paragraph: true, maxLength: 2_000 }],
					}),
				);
				return;

			case "send": {
				if (!interaction.isModalSubmit()) return;
				const text = interaction.fields.getTextInputValue("text").trim();
				if (text === "") throw new UserFacingError("لم يكن هناك شيء لإرسال.");

				try {
					await author.send({ content: text, allowedMentions: { parse: [] } });
				} catch (error) {
					if (error instanceof DiscordAPIError && error.code === RESTJSONErrorCodes.CannotSendMessagesToThisUser) {
						throw new UserFacingError(
							`**@${escapeMarkdown(author.username)}** لا يقبل رسائل مباشرة من البوت، لذلك لم يتم إرسال أي شيء.`,
						);
					}
					throw error;
				}

				client.logger.info({ userId: author.id, by: interaction.user.id }, "[DM_LOG] Replied to a direct message");
				await interaction.reply({
					content: truncate(`أرسلت إلى **@${escapeMarkdown(author.username)}**:
>>> ${text}`, LIMITS.messageContent),
					flags: MessageFlags.Ephemeral,
					allowedMentions: { parse: [] },
				});
				return;
			}

			default:
				return;
		}
	},
});
