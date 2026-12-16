import { PermissionFlagsBits } from "discord.js";
import { MINUTE_MS } from "@config/constants";
import { defineButton } from "@core/button";
import { UserFacingError } from "@core/errors";
import { modalForm, pickedChannelId, redrawPanel } from "@lib/discord";
import { formatDuration } from "@lib/format";
import { ageFromText, applyRaidSettings, RAID_PANEL_ID, raidPanel, readRaidOverview, wholeNumber } from "@lib/raid";
import { recordsSettings } from "@lib/settings";
import { RAID_LIMITS, type RaidPatch } from "@testify/shared";

export default recordsSettings(
	["raid.update"],
	defineButton({
		id: RAID_PANEL_ID,
		ownerOnly: true,

		async run(interaction, context) {
			const guild = interaction.guild;
			if (guild === null) return;

			const permissions = interaction.memberPermissions;
			if (
				permissions?.has(PermissionFlagsBits.ManageGuild) !== true ||
				!permissions.has(PermissionFlagsBits.ModerateMembers)
			) {
				throw new UserFacingError("تحتاجين إلى إدارة السيرفر وأعضاء معتدلون لتغيير حماية الغارات.");
			}

			const ownerId = interaction.user.id;
			const current = await readRaidOverview(guild);

			if (interaction.isButton() && context.action === "age") {
				await interaction.showModal(
					modalForm({
						id: RAID_PANEL_ID,
						action: "save-age",
						args: [ownerId],
						title: "الحد الأدنى من عمر الحساب",
						fields: [
							{
								id: "age",
								label: "طول مثل 30م، 12ه أو 7د؛ 0 بالنسبة للخارج",
								value:
									current.minAccountAgeMinutes === 0 ? "0" : formatDuration(current.minAccountAgeMinutes * MINUTE_MS),
								maxLength: 20,
							},
						],
					}),
				);
				return;
			}

			if (interaction.isButton() && context.action === "spike") {
				await interaction.showModal(
					modalForm({
						id: RAID_PANEL_ID,
						action: "save-spike",
						args: [ownerId],
						title: "إنذارات",
						fields: [
							{
								id: "joins",
								label: `المفاصل، من ${String(RAID_LIMITS.minSpikeJoins)} إلى ${String(RAID_LIMITS.maxSpikeJoins)}`,
								value: String(current.spikeJoins),
								maxLength: 3,
							},
							{
								id: "minutes",
								label: `خلال دقائق، من ${String(RAID_LIMITS.minSpikeMinutes)} إلى ${String(RAID_LIMITS.maxSpikeMinutes)}`,
								value: String(current.spikeMinutes),
								maxLength: 2,
							},
						],
					}),
				);
				return;
			}

			let patch: RaidPatch;
			let note: string;

			if (interaction.isModalSubmit() && context.action === "save-age") {
				const minAccountAgeMinutes = ageFromText(interaction.fields.getTextInputValue("age"));
				if (minAccountAgeMinutes === null) {
					throw new UserFacingError(
						"إعطاء طول في دقائق كاملة، مثل `30m`, `12h` أو `7d`، حتى `28d`، (ديسكورد) أطول وقت. `0` لا يمنع أحد.",
					);
				}
				patch = { minAccountAgeMinutes };
				note = minAccountAgeMinutes === 0 ? "لا أحد يُحتجز الآن." : "يتم حفظ الحد الأدنى من عمر الحساب.";
			} else if (interaction.isModalSubmit() && context.action === "save-spike") {
				const spikeJoins = wholeNumber(
					interaction.fields.getTextInputValue("joins"),
					RAID_LIMITS.minSpikeJoins,
					RAID_LIMITS.maxSpikeJoins,
				);
				const spikeMinutes = wholeNumber(
					interaction.fields.getTextInputValue("minutes"),
					RAID_LIMITS.minSpikeMinutes,
					RAID_LIMITS.maxSpikeMinutes,
				);
				if (spikeJoins === null || spikeMinutes === null) {
					throw new UserFacingError(
						`إعطاء من ${String(RAID_LIMITS.minSpikeJoins)} إلى ${String(RAID_LIMITS.maxSpikeJoins)} المفاصل داخل ${String(RAID_LIMITS.minSpikeMinutes)} إلى ${String(RAID_LIMITS.maxSpikeMinutes)} دقائق.`,
					);
				}
				patch = { spikeJoins, spikeMinutes };
				note = "The spike alert is saved.";
			} else if (interaction.isChannelSelectMenu() && context.action === "channel") {
				const alertChannelId = interaction.values.length === 0 ? null : await pickedChannelId(interaction, guild);
				patch = { alertChannelId };
				note = alertChannelId === null ? "إنذارات غير موثوقة." : `سيتم نشر تحذيرات في <#${alertChannelId}>.`;
			} else if (interaction.isRoleSelectMenu() && context.action === "role") {
				const pingRoleId = interaction.values[0] ?? null;
				patch = { pingRoleId };
				note = pingRoleId === null ? "لا أحد يُصاب بالعصا الآن." : `ستصدر النبض <@&${pingRoleId}>.`;
			} else if (interaction.isButton() && context.action === "toggle") {
				patch = { enabled: !current.enabled };
				note = current.enabled ? "حماية الغارات مغلقة." : "حماية الغارات تعمل.";
			} else {
				return;
			}

			const mentionsEveryRole = interaction.memberPermissions?.has(PermissionFlagsBits.MentionEveryone) === true;
			const saved = await applyRaidSettings(guild, patch, ownerId, mentionsEveryRole);
			await redrawPanel(interaction, raidPanel(saved, ownerId, note));
		},
	}),
);
