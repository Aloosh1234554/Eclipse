import { PermissionFlagsBits } from "discord.js";
import { defineButton } from "@core/button";
import { UserFacingError } from "@core/errors";
import { modalForm, redrawPanel } from "@lib/discord";
import { recordsSettings } from "@lib/settings";
import {
	applyTempVoiceSettings,
	makeLobby,
	parseNameTemplate,
	parseUserLimit,
	readTempVoiceSettings,
	TEMP_VOICE_SETTINGS_ID,
	tempVoiceSettingsPanel,
} from "@lib/tempVoice";
import { TEMP_VOICE_LIMITS, type TempVoiceSettings } from "@testify/shared";

export default recordsSettings(
	["temp-voice.update"],
	defineButton({
		id: TEMP_VOICE_SETTINGS_ID,
		ownerOnly: true,

		async run(interaction, context) {
			const guild = interaction.guild;
			if (guild === null) return;

			if (interaction.memberPermissions?.has(PermissionFlagsBits.ManageGuild) !== true) {
				throw new UserFacingError("تحتاج إلى إدارة سيرفر الإذن لتغيير المشاركة لإنشاء القنوات.");
			}

			const ownerId = interaction.user.id;
			const current = await readTempVoiceSettings(guild);

			if (interaction.isButton() && (context.action === "name" || context.action === "limit")) {
				const naming = context.action === "name";
				await interaction.showModal(
					modalForm({
						id: TEMP_VOICE_SETTINGS_ID,
						action: naming ? "save-name" : "save-limit",
						args: [ownerId],
						title: naming ? "اسم القنوات الجديدة" : "الأشخاص لكل قناة",
						fields: [
							naming
								? {
										id: "value",
										label: "استخدم {user} لإدراج اسم العضو",
										value: current.nameTemplate,
										maxLength: TEMP_VOICE_LIMITS.maxTemplate,
									}
								: {
										id: "value",
										label: "الأشخاص لكل قناة (0 بدون حدود)",
										value: String(current.userLimit),
										maxLength: 2,
									},
						],
					}),
				);
				return;
			}

			let settings: TempVoiceSettings;
			let note: string;

			if (interaction.isModalSubmit() && context.action === "save-name") {
				const nameTemplate = parseNameTemplate(interaction.fields.getTextInputValue("value"));
				settings = await applyTempVoiceSettings(guild, { nameTemplate }, ownerId);
				note = "New channels will use that name.";
			} else if (interaction.isModalSubmit() && context.action === "save-limit") {
				const userLimit = parseUserLimit(interaction.fields.getTextInputValue("value"));
				settings = await applyTempVoiceSettings(guild, { userLimit }, ownerId);
				note = userLimit === 0 ? "القنوات الجديدة لا حدود لها." : `القنوات الجديدة تستمر ${String(userLimit)}.`;
			} else if (interaction.isChannelSelectMenu() && context.action === "lobby") {
				const [lobbyChannelId = null] = interaction.values;
				if (lobbyChannelId === null) return;
				settings = await applyTempVoiceSettings(guild, { lobbyChannelId }, ownerId);
				note = `Joining <#${lobbyChannelId}> will make a channel.`;
			} else if (interaction.isChannelSelectMenu() && context.action === "category") {
				const [categoryId = null] = interaction.values;
				settings = await applyTempVoiceSettings(guild, { categoryId }, ownerId);
				note = categoryId === null ? "القنوات الجديدة تذهب إلى جانب الردهة." : `القنوات الجديدة تدخل <#${categoryId}>.`;
			} else if (interaction.isButton() && context.action === "make-lobby") {
				settings = await makeLobby(guild, ownerId);
				note = `Made <#${settings.lobbyChannelId ?? ""}>. Turn it on when you are ready.`;
			} else if (interaction.isButton() && context.action === "toggle") {
				settings = await applyTempVoiceSettings(guild, { enabled: !current.enabled }, ownerId);
				note = settings.enabled ? "انضموا لخلق." : "انضموا لخلق غير فعال.";
			} else {
				return;
			}

			await redrawPanel(interaction, tempVoiceSettingsPanel(settings, ownerId, note));
		},
	}),
);
