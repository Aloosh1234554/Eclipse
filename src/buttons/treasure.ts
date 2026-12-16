import { ButtonStyle, MessageFlags, PermissionFlagsBits } from "discord.js";
import { MINUTE_MS } from "@config/constants";
import { defineButton } from "@core/button";
import { UserFacingError } from "@core/errors";
import { getTreasureConfig, saveTreasureConfig } from "@database/repositories/treasureRepository";
import { confirmRow, errorEmbed, modalForm, type RenderedScreen, warningEmbed } from "@lib/discord";
import { normaliseTreasure } from "@lib/economy";
import { formatDuration, formatNumber } from "@lib/format";
import { parseRange, parseWholeNumber, settingsPanel, statusValue, recordsSettings } from "@lib/settings";
import { TREASURE_DEFAULTS, TREASURE_LIMITS, type TreasureSettings } from "@testify/shared";

const TREASURE_PANEL_ID = "treasure";

type Settings = TreasureSettings;

export const settingsOf = normaliseTreasure;

/** The panel's shape carries `configured`, which is not a stored column. */
function toStored(settings: Settings): Omit<Settings, "enabled" | "configured"> & { isEnabled: boolean } {
	const { configured: _configured, enabled, ...rest } = settings;

	return { ...rest, isEnabled: enabled };
}

export function treasurePanel(settings: Settings, configured: boolean): RenderedScreen {
	return settingsPanel({
		id: TREASURE_PANEL_ID,
		category: "economy",
		title: "⁇ ️ قطرات الخزانة - إعدادات",
		description: configured
			? "النقود العشوائية تنخفض في الدردشة اضغط على الإعداد لتغييرها."
			: "لم يتم تشغيلها بعد هذه هي الإعدادات الافتراضية - اضغط **التوجل** لتنشيط قطرات.",
		fields: [
			{ name: "Status", value: statusValue(settings.enabled) },
			{ name: "Messages between drops", value: `${settings.minMessages}–${settings.maxMessages}` },
			{ name: "Drop size", value: `${formatNumber(settings.minAmount)}–${formatNumber(settings.maxAmount)}` },
			{ name: "Cooldown", value: formatDuration(settings.cooldownMs) },
		].map((field) => ({ label: field.name, value: field.value })),
		actions: [
			{
				action: "toggle",
				label: settings.enabled ? "تعطيل" : "تفعيل",
				style: settings.enabled ? ButtonStyle.Danger : ButtonStyle.Success,
			},
			{ action: "edit-messages", label: "نطاق الرسائل" },
			{ action: "edit-amount", label: "حجم قطرة" },
			{ action: "edit-cooldown", label: "مدة الانتظار" },
			{ action: "reset", label: "إعادة تعيينها إلى الإعدادات القابلة للتخلف" },
		],
	});
}

async function render(guildId: string): Promise<RenderedScreen> {
	const config = await getTreasureConfig(guildId);
	return treasurePanel(settingsOf(config), config !== null);
}

export default recordsSettings(
	["treasure.update"],
	defineButton({
		id: TREASURE_PANEL_ID,

		async run(interaction, context) {
			if (interaction.guild === null) return;
			const guildId = interaction.guild.id;

			if (interaction.memberPermissions?.has(PermissionFlagsBits.ManageGuild) !== true) {
				throw new UserFacingError("تحتاج إلى إدارة السيرفر الإذن لتغيير هذه الإعدادات.");
			}

			const current = settingsOf(await getTreasureConfig(guildId));

			if (interaction.isButton()) {
				switch (context.action) {
					case "toggle":
						await saveTreasureConfig(guildId, {
							...toStored(current),
							isEnabled: !current.enabled,
							lastModifiedBy: interaction.user.id,
						});
						await interaction.update(await render(guildId));
						return;

					case "edit-messages":
						await interaction.showModal(
							modalForm({
								id: TREASURE_PANEL_ID,
								action: "save-messages",
								title: "الرسائل بين قطرات",
								fields: [
									{ id: "min", label: "أقل رسائل", value: String(current.minMessages) },
									{ id: "max", label: "معظم الرسائل", value: String(current.maxMessages) },
								],
							}),
						);
						return;

					case "edit-amount":
						await interaction.showModal(
							modalForm({
								id: TREASURE_PANEL_ID,
								action: "save-amount",
								title: "حجم قطرة",
								fields: [
									{ id: "min", label: "أصغر قطرة", value: String(current.minAmount) },
									{ id: "max", label: "أكبر قطرة", value: String(current.maxAmount) },
								],
							}),
						);
						return;

					case "edit-cooldown":
						await interaction.showModal(
							modalForm({
								id: TREASURE_PANEL_ID,
								action: "save-cooldown",
								title: "مدة الانتظار",
								fields: [
									{
										id: "minutes",
										label: "الدقائق بين قطرات",
										value: String(Math.round(current.cooldownMs / MINUTE_MS)),
									},
								],
							}),
						);
						return;

					case "reset":
						await interaction.update({
							embeds: [
								warningEmbed("ضع كل كنز في وضعه المفقود، سواء كانت قطرات على البقاء كما هو."),
							],
							components: [confirmRow(TREASURE_PANEL_ID, "reset", interaction.user.id)],
						});
						return;

					case "reset-yes":
						await saveTreasureConfig(guildId, {
							...TREASURE_DEFAULTS,
							isEnabled: current.enabled,
							lastModifiedBy: interaction.user.id,
						});
						await interaction.update(await render(guildId));
						return;

					case "reset-no":
						await interaction.update(await render(guildId));
						return;

					default:
						return;
				}
			}

			if (!interaction.isModalSubmit()) return;

			const fields = interaction.fields;
			const problems: string[] = [];
			const next: Settings = { ...current };

			if (context.action === "save-messages" || context.action === "save-amount") {
				const messages = context.action === "save-messages";
				const range = parseRange(
					{ min: fields.getTextInputValue("min"), max: fields.getTextInputValue("max") },
					messages
						? { min: "أقل رسائل", max: "معظم الرسائل", order: "القليل لا يمكن أن يكون أكثر من الأكثر." }
						: { min: "أصغر قطرة", max: "أكبر قطرة", order: "أصغر لا يمكن أن يكون أكثر من أكبر." },
					messages
						? { min: TREASURE_LIMITS.minMessages, max: TREASURE_LIMITS.maxMessages }
						: { min: TREASURE_LIMITS.minAmount, max: TREASURE_LIMITS.maxAmount },
				);

				if (!range.ok) problems.push(...range.problems);
				else if (messages) Object.assign(next, { minMessages: range.min, maxMessages: range.max });
				else Object.assign(next, { minAmount: range.min, maxAmount: range.max });
			} else if (context.action === "save-cooldown") {
				const minutes = parseWholeNumber(fields.getTextInputValue("minutes"), "Minutes", {
					min: TREASURE_LIMITS.minCooldownMinutes,
					max: TREASURE_LIMITS.maxCooldownMinutes,
				});

				if (!minutes.ok) problems.push(minutes.reason);
				else next.cooldownMs = minutes.value * MINUTE_MS;
			} else {
				return;
			}

			if (problems.length > 0) {
				await interaction.reply({ embeds: [errorEmbed(problems.join("\n"))], flags: MessageFlags.Ephemeral });
				return;
			}

			await saveTreasureConfig(guildId, { ...toStored(next), lastModifiedBy: interaction.user.id });

			// A modal opened elsewhere cannot edit this message, so it answers privately.
			if (interaction.isFromMessage()) await interaction.update(await render(guildId));
			else await interaction.reply({ ...(await render(guildId)), flags: MessageFlags.Ephemeral });
		},
	}),
);
