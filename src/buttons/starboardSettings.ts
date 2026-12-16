import { PermissionFlagsBits } from "discord.js";
import { defineButton } from "@core/button";
import { UserFacingError } from "@core/errors";
import { modalForm, pickedChannelId, redrawPanel } from "@lib/discord";
import { recordsSettings } from "@lib/settings";
import {
	applyStarboardSettings,
	parseThreshold,
	readStarboardSettings,
	STARBOARD_SETTINGS_ID,
	starboardSettingsPanel,
} from "@lib/starboard";
import { STARBOARD_LIMITS } from "@testify/shared";

export default recordsSettings(
	["starboard.update"],
	defineButton({
		id: STARBOARD_SETTINGS_ID,
		ownerOnly: true,

		async run(interaction, context) {
			const guild = interaction.guild;
			if (guild === null) return;

			if (interaction.memberPermissions?.has(PermissionFlagsBits.ManageGuild) !== true) {
				throw new UserFacingError("تحتاج إلى إذن إدارة السيرفر لتغيير الجهاز اليميني.");
			}

			const ownerId = interaction.user.id;
			const current = await readStarboardSettings(guild);

			if (interaction.isButton() && context.action === "threshold") {
				await interaction.showModal(
					modalForm({
						id: STARBOARD_SETTINGS_ID,
						action: "save-threshold",
						args: [ownerId],
						title: "نجمة مطلوبة",
						fields: [
							{
								id: "threshold",
								label: `النجوم المطلوبة (${String(STARBOARD_LIMITS.minThreshold)} إلى ${String(STARBOARD_LIMITS.maxThreshold)})`,
								value: String(current.threshold),
								maxLength: 2,
							},
						],
					}),
				);
				return;
			}

			let settings;
			let note: string;

			if (interaction.isModalSubmit() && context.action === "save-threshold") {
				const threshold = parseThreshold(interaction.fields.getTextInputValue("threshold"));
				settings = await applyStarboardSettings(guild, { threshold }, ownerId);
				note = `A message now needs ${String(threshold)} ⭐.`;
			} else if (interaction.isChannelSelectMenu() && context.action === "channel") {
				const channelId = await pickedChannelId(interaction, guild);
				if (channelId === null) return;
				settings = await applyStarboardSettings(guild, { channelId }, ownerId);
				note = `Starred messages will be reposted in <#${channelId}>.`;
			} else if (interaction.isButton() && context.action === "self") {
				settings = await applyStarboardSettings(guild, { selfStar: !current.selfStar }, ownerId);
				note = settings.selfStar ? "نجوم المؤلف نفسه تعتبر." : "نجمة المؤلف لم تعد تعتبر.";
			} else if (interaction.isButton() && context.action === "toggle") {
				settings = await applyStarboardSettings(guild, { enabled: !current.enabled }, ownerId);
				note = settings.enabled ? "الجهاز اليميني يعمل." : "الجهاز اليميني مغلق.";
			} else {
				return;
			}

			await redrawPanel(interaction, starboardSettingsPanel(settings, ownerId, note));
		},
	}),
);
