import { PermissionFlagsBits } from "discord.js";
import { defineButton } from "@core/button";
import { UserFacingError } from "@core/errors";
import { readerLanguage } from "@core/language";
import { deleteVerifyConfig, getVerifyConfig, saveVerifyConfig } from "@database/repositories/verificationRepository";
import { modalForm, pickedChannelId, redrawPanel } from "@lib/discord";
import { chooserProblem, offerProblem } from "@lib/roles";
import {
	isReady,
	normaliseVerify,
	publishVerifyPanel,
	roleTooHigh,
	VERIFY_PANEL_ID,
	type VerifyConfig,
	verifyPanel,
	recordsSettings,
} from "@lib/settings";

async function currentConfig(guildId: string): Promise<VerifyConfig> {
	return normaliseVerify(await getVerifyConfig(guildId));
}

export default recordsSettings(
	["verification.update"],
	defineButton({
		id: VERIFY_PANEL_ID,
		ownerOnly: true,

		async run(interaction, context) {
			if (interaction.guild === null) return;

			if (interaction.memberPermissions?.has(PermissionFlagsBits.ManageGuild) !== true) {
				throw new UserFacingError("تحتاج إلى إدارة السيرفر إذن لتغيير التحقق.");
			}

			const guild = interaction.guild;
			const ownerId = interaction.user.id;
			const config = await currentConfig(guild.id);

			const show = async (next: VerifyConfig, note?: string): Promise<void> => {
				const state = {
					config: next,
					roleTooHigh: roleTooHigh(guild, next.roleId),
					...(note !== undefined ? { note } : {}),
				};
				await redrawPanel(interaction, verifyPanel(state, ownerId));
			};

			switch (context.action) {
				case "channel": {
					const channelId = await pickedChannelId(interaction, guild);
					if (channelId === null) return;

					const messageId = channelId === config.channelId ? config.messageId : null;
					await saveVerifyConfig(guild.id, { channelId, messageId, message: config.message });
					await show({ ...config, channelId, messageId });
					return;
				}

				case "role": {
					if (!interaction.isRoleSelectMenu()) return;

					const [roleId] = interaction.values;
					if (roleId === undefined) return;

					// Whoever verifies is given it, so it asks what the dashboard does: Manage Roles, and a role in reach.
					const member = await guild.members.fetch(ownerId).catch(() => null);
					if (member === null) throw new UserFacingError("لم أجدك في هذا السيرفر.");
					const problem = chooserProblem(member, roleId, guild, offerProblem);
					if (problem !== null) {
						await show(config, problem);
						return;
					}

					await saveVerifyConfig(guild.id, { roleId, message: config.message });
					await show({ ...config, roleId });
					return;
				}

				case "edit": {
					if (!interaction.isMessageComponent()) return;

					await interaction.showModal(
						modalForm({
							id: VERIFY_PANEL_ID,
							action: "save-message",
							args: [ownerId],
							title: "محتوى لوحة التذاكر",
							fields: [
								{ id: "message", label: "يظهر فوق زر التحقق", paragraph: true, value: config.message },
							],
						}),
					);
					return;
				}

				case "save-message": {
					if (!interaction.isModalSubmit()) return;

					const message = interaction.fields.getTextInputValue("message").trim();
					if (message.length === 0) throw new UserFacingError("أدخل رسالة للوحة.");

					await saveVerifyConfig(guild.id, { message });
					const next = { ...config, message };

					if (next.messageId !== null && isReady(next)) {
						await publishVerifyPanel(guild, next, readerLanguage(interaction));
					}
					await show(next, "-تحدث الكلمات.");
					return;
				}

				case "post": {
					if (!isReady(config)) throw new UserFacingError("اختر قناة و دور أولاً.");

					const messageId = await publishVerifyPanel(guild, config, readerLanguage(interaction));
					await saveVerifyConfig(guild.id, { messageId });
					await show({ ...config, messageId }, "نُشرت لوحة التحقق وأصبحت جاهزة للأعضاء.");
					return;
				}

				case "off": {
					await deleteVerifyConfig(guild.id);
					await show(await currentConfig(guild.id), "التحقق من التحقق غير فعال، اللوحة المعلقة لم تعد تعمل.");
					return;
				}

				default:
					return;
			}
		},
	}),
);
