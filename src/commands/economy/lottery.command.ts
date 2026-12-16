import { PermissionFlagsBits } from "discord.js";
import { strings } from "@config/strings";
import { defineCommand, inGuild, textChannelOption } from "@core/command";
import { UserFacingError } from "@core/errors";
import { readerLanguage } from "@core/language";
import { type LotteryFrequency } from "@database/models/lottery.schema";
import { adjustWallet, debitWallet, requireAccount } from "@database/repositories/economyRepository";
import {
	addEntry,
	deleteLottery,
	getLottery,
	intervalFor,
	saveLottery,
} from "@database/repositories/lotteryRepository";
import { embed, reply, requirePostable, successEmbed } from "@lib/discord";
import { capitalise, discordTime, formatNumber } from "@lib/format";
import { recordsSettings } from "@lib/settings";

const FREQUENCIES: LotteryFrequency[] = ["hourly", "daily", "weekly"];

export default recordsSettings(
	["lottery.update"],
	defineCommand({
		name: "lottery",
		description: "Runs and enters the server lottery.",
		category: "economy",
		guildOnly: true,
		subcommands: [
			{
				name: "info",
				description: "Show the current lottery.",
				async run(interaction) {
					const guild = inGuild(interaction);
					const lottery = await getLottery(guild.id);
					if (!lottery) throw new UserFacingError("لا يوجد حفلات قمار في هذا السيرفر.");

					const tickets = lottery.entries.reduce((total, entry) => total + entry.tickets, 0);
					const mine = lottery.entries.find((entry) => entry.userId === interaction.user.id)?.tickets ?? 0;

					await reply(interaction, {
						embeds: [
							embed({
								category: "economy",
								title: "⁇ ️ حفلات اليانصيب",
								fields: [
									{ name: "قيمة الجوائز", value: `**${formatNumber(lottery.prizePool)}**`, inline: true },
									{ name: "رسوم المشاركة", value: formatNumber(lottery.entryFee), inline: true },
									{ name: "الفائزون في كل سحب", value: formatNumber(lottery.maxWinners), inline: true },
									{ name: "التذاكر المباعة", value: formatNumber(tickets), inline: true },
									{ name: "تذاكرك", value: formatNumber(mine), inline: true },
									{ name: "السحوبات", value: capitalise(lottery.frequency), inline: true },
									{ name: "السحب التالي", value: discordTime(lottery.nextDrawTime, "R"), inline: true },
									{
										name: "الحالة",
										value: lottery.isFrozen ? "❄️ Frozen" : lottery.isActive ? "🟢 Running" : "⚪ Stopped",
										inline: true,
									},
								],
							}),
						],
					});
				},
			},
			{
				name: "enter",
				private: true,
				description: "Buy lottery tickets.",
				options: [{ name: "tickets", description: "How many tickets to buy.", type: "integer", min: 1, max: 100 }],
				async run(interaction) {
					const guild = inGuild(interaction);
					const lottery = await getLottery(guild.id);
					if (!lottery) throw new UserFacingError("لا يوجد حفلات قمار في هذا السيرفر.");
					if (!lottery.isActive) throw new UserFacingError("لا يجري اليانصيب الآن.");
					if (lottery.isFrozen) throw new UserFacingError("اليانصيب تم تجميده ولا يقبل الدخول.");

					const tickets = interaction.options.getInteger("tickets") ?? 1;
					const cost = lottery.entryFee * tickets;

					const account = await requireAccount(guild.id, interaction.user.id);
					const paid = await debitWallet(guild.id, interaction.user.id, cost);
					if (!paid) throw new UserFacingError(strings.economy.insufficientWallet(cost - account.wallet));

					const updated = await addEntry(
						guild.id,
						{ userId: interaction.user.id, userTag: interaction.user.username, tickets },
						cost,
					);
					if (!updated) {
						await adjustWallet(guild.id, interaction.user.id, cost);
						throw new UserFacingError("لقد أغلقت اليانصيب قبل وصولك تمّ إرجاعك.");
					}

					await reply(interaction, {
						embeds: [
							successEmbed(
								`لقد اشتريت **${formatNumber(tickets)}** ${tickets === 1 ? "ticket" : "tickets"} لـ **${formatNumber(cost)}**. جمع الجوائز الآن **${formatNumber(updated.prizePool)}**.`,
							),
						],
					});
				},
			},
			{
				name: "setup",
				private: true,
				permissions: [PermissionFlagsBits.ManageGuild],
				description: "Create or reconfigure the lottery.",
				options: [
					{ name: "entry-fee", description: "Cost of one ticket.", type: "integer", required: true, min: 1 },
					{ name: "channel", description: "Where draws are announced.", type: "channel", required: true },
					{
						name: "frequency",
						description: "How often the draw runs.",
						type: "string",
						choices: FREQUENCIES.map((frequency) => ({ name: frequency, value: frequency })),
					},
					{ name: "winners", description: "How many winners per draw.", type: "integer", min: 1, max: 10 },
					{ name: "base-pool", description: "Prize money seeded into every round.", type: "integer", min: 0 },
				],
				async run(interaction) {
					const guild = inGuild(interaction);
					const channel = textChannelOption(interaction, "channel");
					if (!channel?.isTextBased() || !channel.isSendable()) {
						throw new UserFacingError("اختر قناة نصية يمكنني نشر النتائج فيها.");
					}
					requirePostable(channel, readerLanguage(interaction), [PermissionFlagsBits.EmbedLinks]);

					const typed = interaction.options.getString("frequency");
					const frequency = FREQUENCIES.find((one) => one === typed) ?? "weekly";
					const basePrizePool = interaction.options.getInteger("base-pool") ?? 0;

					await saveLottery(guild.id, {
						isActive: true,
						isFrozen: false,
						entryFee: interaction.options.getInteger("entry-fee", true),
						maxWinners: interaction.options.getInteger("winners") ?? 1,
						frequency,
						basePrizePool,
						nextDrawTime: new Date(Date.now() + intervalFor(frequency)),
						announcementChannelId: channel.id,
						lastModifiedBy: interaction.user.id,
					});

					await reply(interaction, {
						embeds: [
							successEmbed(
								`اليانصيب يجري، إنه يسحب ${frequency} في ${channel.toString()}، والمسرحية الأولى هي ${discordTime(Date.now() + intervalFor(frequency), "R")}. المشاركون \`/lottery enter\`.`,
							),
						],
					});
				},
			},
			{
				name: "freeze",
				private: true,
				permissions: [PermissionFlagsBits.ManageGuild],
				description: "Pause or resume the lottery.",
				options: [{ name: "frozen", description: "Whether the lottery is frozen.", type: "boolean", required: true }],
				async run(interaction) {
					const guild = inGuild(interaction);
					const lottery = await getLottery(guild.id);
					if (!lottery) throw new UserFacingError("لا يوجد حفلات قمار في هذا السيرفر.");

					const frozen = interaction.options.getBoolean("frozen", true);
					await saveLottery(guild.id, { isFrozen: frozen, lastModifiedBy: interaction.user.id });

					await reply(interaction, {
						embeds: [successEmbed(frozen ? "اليانصيب جمد." : "اليانصيب يبدأ مرة أخرى.")],
					});
				},
			},
			{
				name: "delete",
				private: true,
				permissions: [PermissionFlagsBits.ManageGuild],
				description: "Remove the lottery entirely.",
				async run(interaction) {
					const guild = inGuild(interaction);
					const removed = await deleteLottery(guild.id);
					if (!removed) throw new UserFacingError("لا يوجد حفلات قمار في هذا السيرفر.");

					await reply(interaction, { embeds: [successEmbed("تم حذف اليانصيب.")] });
				},
			},
		],
	}),
);
