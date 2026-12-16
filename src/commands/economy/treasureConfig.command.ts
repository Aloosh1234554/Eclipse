import { PermissionFlagsBits } from "discord.js";
import { settingsOf, treasurePanel } from "@buttons/treasure";
import { TREASURE_DEFAULTS } from "@config/constants";
import { defineCommand, inGuild } from "@core/command";
import { UserFacingError } from "@core/errors";
import { getTreasureConfig, saveTreasureConfig } from "@database/repositories/treasureRepository";
import { embed, reply, successEmbed } from "@lib/discord";
import { formatDuration, formatNumber } from "@lib/format";
import { recordsSettings } from "@lib/settings";

export default recordsSettings(
	["treasure.update"],
	defineCommand({
		name: "treasure",
		description: "Configures random money drops in chat.",
		category: "economy",
		private: true,
		guildOnly: true,
		permissions: [PermissionFlagsBits.ManageGuild],
		subcommands: [
			{
				name: "configure",
				description: "Set how treasure drops behave.",
				options: [
					{ name: "enabled", description: "Whether drops happen at all.", type: "boolean", required: true },
					{
						name: "min-messages",
						description: "Fewest messages between drops.",
						type: "integer",
						min: 5,
						max: 500,
					},
					{
						name: "max-messages",
						description: "Most messages between drops.",
						type: "integer",
						min: 5,
						max: 1000,
					},
					{ name: "min-amount", description: "Smallest drop.", type: "integer", min: 1, max: 100000 },
					{ name: "max-amount", description: "Largest drop.", type: "integer", min: 1, max: 100000 },
				],
				async run(interaction) {
					const guild = inGuild(interaction);
					const existing = await getTreasureConfig(guild.id);

					const minMessages =
						interaction.options.getInteger("min-messages") ?? existing?.minMessages ?? TREASURE_DEFAULTS.minMessages;
					const maxMessages =
						interaction.options.getInteger("max-messages") ?? existing?.maxMessages ?? TREASURE_DEFAULTS.maxMessages;
					const minAmount =
						interaction.options.getInteger("min-amount") ?? existing?.minAmount ?? TREASURE_DEFAULTS.minAmount;
					const maxAmount =
						interaction.options.getInteger("max-amount") ?? existing?.maxAmount ?? TREASURE_DEFAULTS.maxAmount;

					if (minMessages > maxMessages)
						throw new UserFacingError("الحد الأدنى من عدد الرسائل لا يمكن أن يتجاوز الحد الأقصى.");
					if (minAmount > maxAmount) throw new UserFacingError("الحد الأدنى لا يمكن أن يتجاوز الحد الأقصى.");

					await saveTreasureConfig(guild.id, {
						isEnabled: interaction.options.getBoolean("enabled", true),
						minMessages,
						maxMessages,
						minAmount,
						maxAmount,
						cooldownMs: existing?.cooldownMs ?? TREASURE_DEFAULTS.cooldownMs,
						lastModifiedBy: interaction.user.id,
					});

					await reply(interaction, { embeds: [successEmbed("إعدادات تقديم الخزينة محفوظة.")] });
				},
			},
			{
				name: "status",
				description: "Show the current treasure settings.",
				async run(interaction) {
					const guild = inGuild(interaction);
					const config = await getTreasureConfig(guild.id);

					await reply(interaction, {
						embeds: [
							embed({
								category: "economy",
								title: "تسقط الكنز",
								description: config
									? config.isEnabled
										? "Enabled."
										: "تم تشكيلها ولكن غير فعال حالياً."
									: "لم يتم تشكيلها `/treasure configure`.",
								...(config
									? {
											fields: [
												{
													name: "الرسائل بين الكنوز",
													value: `${config.minMessages}\u2013${config.maxMessages}`,
													inline: true,
												},
												{
													name: "قيمة الكنز",
													value: `${formatNumber(config.minAmount)}\u2013${formatNumber(config.maxAmount)}`,
													inline: true,
												},
												{ name: "مدة الانتظار", value: formatDuration(config.cooldownMs), inline: true },
											],
										}
									: {}),
							}),
						],
					});
				},
			},
		],

		async run(interaction) {
			const guild = inGuild(interaction);
			const config = await getTreasureConfig(guild.id);

			await reply(interaction, treasurePanel(settingsOf(config), config !== null));
		},
	}),
);
