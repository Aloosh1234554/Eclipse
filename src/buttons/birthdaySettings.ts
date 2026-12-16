import { PermissionFlagsBits } from "discord.js";
import { defineButton } from "@core/button";
import { UserFacingError } from "@core/errors";
import { applyBirthdaySettings, BIRTHDAY_PANEL_ID, birthdaySettingsPanel, readBirthdayOverview } from "@lib/birthdays";
import { modalForm, pickedChannelId, redrawPanel } from "@lib/discord";
import { recordsSettings } from "@lib/settings";
import { BIRTHDAY_LIMITS, sanitiseText } from "@testify/shared";

export default recordsSettings(
	["birthdays.update"],
	defineButton({
		id: BIRTHDAY_PANEL_ID,
		ownerOnly: true,

		async run(interaction, context) {
			const guild = interaction.guild;
			if (guild === null) return;

			if (interaction.memberPermissions?.has(PermissionFlagsBits.ManageGuild) !== true) {
				throw new UserFacingError("تحتاج إلى إدارة السيرفر الإذن لتغيير المشاركات عيد ميلاد.");
			}

			const ownerId = interaction.user.id;
			const current = await readBirthdayOverview(guild);

			if (interaction.isButton() && context.action === "edit") {
				await interaction.showModal(
					modalForm({
						id: BIRTHDAY_PANEL_ID,
						action: "save-message",
						args: [ownerId],
						title: "رسالة عيد ميلاد",
						fields: [
							{
								id: "message",
								label: "الرسالة",
								value: current.message,
								paragraph: true,
								maxLength: BIRTHDAY_LIMITS.maxMessage,
							},
						],
					}),
				);
				return;
			}

			let note: string;
			if (interaction.isModalSubmit() && context.action === "save-message") {
				const message = sanitiseText(interaction.fields.getTextInputValue("message"));
				if (message === "") throw new UserFacingError("اكتب شيئاً لتقوليه في رسالة عيد ميلادك.");
				await applyBirthdaySettings(guild, { message }, ownerId);
				note = "The birthday message is saved.";
			} else if (interaction.isChannelSelectMenu() && context.action === "channel") {
				const channelId = await pickedChannelId(interaction, guild);
				if (channelId === null) return;
				await applyBirthdaySettings(guild, { channelId }, ownerId);
				note = `Birthdays will be posted in <#${channelId}>.`;
			} else if (interaction.isButton() && context.action === "toggle") {
				const saved = await applyBirthdaySettings(guild, { enabled: !current.enabled }, ownerId);
				note = saved.enabled ? "رسائل عيد ميلاد على." : "رسائل عيد ميلاد غير متاحة.";
			} else {
				return;
			}

			const overview = await readBirthdayOverview(guild);
			await redrawPanel(interaction, birthdaySettingsPanel(overview, overview.shared, ownerId, note));
		},
	}),
);
