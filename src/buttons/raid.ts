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
				throw new UserFacingError("تحتاج إلى صلاحيتي إدارة السيرفر والإشراف على الأعضاء لتعديل الحماية من الرايد.");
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
								label: "اكتب 30m أو 12h أو 7d أو 0 لإيقاف التقييد",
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
						title: "تنبيهات الانضمام الجماعي",
						fields: [
							{
								id: "joins",
								label: `عدد المنضمين، من ${String(RAID_LIMITS.minSpikeJoins)} إلى ${String(RAID_LIMITS.maxSpikeJoins)}`,
								value: String(current.spikeJoins),
								maxLength: 3,
							},
							{
								id: "minutes",
								label: `المدة بالدقائق، من ${String(RAID_LIMITS.minSpikeMinutes)} إلى ${String(RAID_LIMITS.maxSpikeMinutes)}`,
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
						"اكتب مدة بالدقائق الكاملة مثل `30m` أو `12h` أو `7d`. الحد الأقصى `28d`. استخدم `0` لإيقاف التقييد.",
					);
				}
				patch = { minAccountAgeMinutes };
				note = minAccountAgeMinutes === 0 ? "توقّف تقييد الحسابات الجديدة." : "حُفظ الحد الأدنى لعمر الحساب.";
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
						`اختر من ${String(RAID_LIMITS.minSpikeJoins)} إلى ${String(RAID_LIMITS.maxSpikeJoins)} انضمامًا خلال مدة من ${String(RAID_LIMITS.minSpikeMinutes)} إلى ${String(RAID_LIMITS.maxSpikeMinutes)} دقائق.`,
					);
				}
				patch = { spikeJoins, spikeMinutes };
				note = "حُفظت إعدادات تنبيه الانضمام الجماعي.";
			} else if (interaction.isChannelSelectMenu() && context.action === "channel") {
				const alertChannelId = interaction.values.length === 0 ? null : await pickedChannelId(interaction, guild);
				patch = { alertChannelId };
				note = alertChannelId === null ? "أوقفت تنبيهات الرايد." : `حُفظت قناة التنبيهات <#${alertChannelId}>.`;
			} else if (interaction.isRoleSelectMenu() && context.action === "role") {
				const pingRoleId = interaction.values[0] ?? null;
				patch = { pingRoleId };
				note = pingRoleId === null ? "لن يشير التنبيه إلى أي رتبة." : `سيشير التنبيه إلى <@&${pingRoleId}>.`;
			} else if (interaction.isButton() && context.action === "toggle") {
				patch = { enabled: !current.enabled };
				note = current.enabled ? "توقفت الحماية من الرايد." : "فُعّلت الحماية من الرايد.";
			} else {
				return;
			}

			const mentionsEveryRole = interaction.memberPermissions?.has(PermissionFlagsBits.MentionEveryone) === true;
			const saved = await applyRaidSettings(guild, patch, ownerId, mentionsEveryRole);
			await redrawPanel(interaction, raidPanel(saved, ownerId, note));
		},
	}),
);
