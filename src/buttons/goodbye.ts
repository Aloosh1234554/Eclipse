import { MessageFlags, PermissionFlagsBits } from "discord.js";
import { defineButton } from "@core/button";
import { UserFacingError } from "@core/errors";
import { modalForm, pickedChannelId, redrawPanel } from "@lib/discord";
import { recordsSettings } from "@lib/settings";
import { applyGoodbye, farewellFor, GOODBYE_PANEL_ID, goodbyePanel, readGoodbye } from "@lib/welcome";
import { GOODBYE_STYLES, type GoodbyeStyle, sanitiseText, WELCOME_LIMITS } from "@testify/shared";

const isStyle = (value: string | undefined): value is GoodbyeStyle =>
	(GOODBYE_STYLES as readonly string[]).includes(value ?? "");

export default recordsSettings(
	["goodbye.update"],
	defineButton({
		id: GOODBYE_PANEL_ID,
		ownerOnly: true,

		async run(interaction, context) {
			const guild = interaction.guild;
			if (guild === null) return;

			if (interaction.memberPermissions?.has(PermissionFlagsBits.ManageGuild) !== true) {
				throw new UserFacingError("تحتاج إلى إذن إدارة السيرفر لتغيير رسالة وداع.");
			}

			const ownerId = interaction.user.id;
			const current = await readGoodbye(guild);

			if (interaction.isButton() && context.action === "edit") {
				await interaction.showModal(
					modalForm({
						id: GOODBYE_PANEL_ID,
						action: "save-message",
						args: [ownerId],
						title: "رسالة وداع",
						fields: [
							{
								id: "message",
								label: "الرسالة",
								value: current.message,
								paragraph: true,
								maxLength: WELCOME_LIMITS.maxMessage,
							},
						],
					}),
				);
				return;
			}

			if (interaction.isButton() && context.action === "preview") {
				const member = await guild.members.fetch(interaction.user.id).catch(() => null);
				if (member === null) throw new UserFacingError("لم أستطع قراءة ملف عضوك.");

				await interaction.reply({ ...farewellFor(member, current), flags: MessageFlags.Ephemeral });
				return;
			}

			let settings;
			let note: string;

			if (interaction.isModalSubmit() && context.action === "save-message") {
				const message = sanitiseText(interaction.fields.getTextInputValue("message"));
				if (message === "") throw new UserFacingError("اكتب شيئاً لتقول وداعاً.");
				settings = await applyGoodbye(guild, { message }, ownerId);
				note = "The goodbye message is saved.";
			} else if (interaction.isChannelSelectMenu() && context.action === "channel") {
				const channelId = await pickedChannelId(interaction, guild);
				if (channelId === null) return;
				settings = await applyGoodbye(guild, { channelId }, ownerId);
				note = `Goodbyes will be posted in <#${channelId}>.`;
			} else if (interaction.isButton() && context.action === "style") {
				const style = context.args[0];
				if (!isStyle(style)) return;
				settings = await applyGoodbye(guild, { style }, ownerId);
				note = style === "embed" ? "الرسالة الوداعية يتم إرسالها كرسالة مُصممة." : "الوداع يُرسل كرسالة بسيطة.";
			} else if (interaction.isButton() && context.action === "toggle") {
				settings = await applyGoodbye(guild, { enabled: !current.enabled }, ownerId);
				note = settings.enabled ? "رسائل الوداع على." : "رسائل الوداع غير موصية.";
			} else {
				return;
			}

			await redrawPanel(interaction, goodbyePanel(settings, ownerId, note));
		},
	}),
);
