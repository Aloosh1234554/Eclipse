import { defineCommand, inGuild } from "@core/command";
import { getGuildTotals, requireAccount } from "@database/repositories/economyRepository";
import { embed, reply } from "@lib/discord";
import { decayValue, petStatus } from "@lib/economy";
import { discordTime, formatNumber, mentionOf } from "@lib/format";

export default defineCommand({
	name: "economy-info",
	description: "Detailed economy information.",
	category: "economy",
	private: true,
	guildOnly: true,
	subcommands: [
		{
			name: "account",
			description: "Everything about one account.",
			options: [{ name: "user", description: "Whose account. Defaults to you.", type: "user" }],
			async run(interaction) {
				const guild = inGuild(interaction);
				const target = interaction.options.getUser("user") ?? interaction.user;
				const account = await requireAccount(guild.id, target.id);

				const pet = account.pet;
				const petLine =
					pet && pet.petId !== null
						? (() => {
								const happiness = decayValue(pet.happiness, pet.lastWalked);
								const hunger = decayValue(pet.hunger, pet.lastFed);
								const status = petStatus(happiness, hunger);
								return `${pet.emoji ?? ""} **${pet.name ?? "Unnamed"}** \u2014 ${status.emoji} ${status.mood}`;
							})()
						: "لا حيوان أليف";

				await reply(interaction, {
					embeds: [
						embed({
							category: "economy",
							title: `👛 ${target.username}حسابها`,
							fields: [
								{ name: "المحفظة", value: `**${formatNumber(account.wallet)}**`, inline: true },
								{ name: "البنك", value: `**${formatNumber(account.bank)}**`, inline: true },
								{ name: "صافي الثروة", value: `**${formatNumber(account.wallet + account.bank)}**`, inline: true },
								{ name: "الوظيفة", value: `${account.job} · level ${String(account.jobLevel)}`, inline: true },
								{
									name: "أيام المكافآت المتتالية",
									value: `${formatNumber(account.dailyStreak)} ${account.dailyStreak === 1 ? "day" : "days"}`,
									inline: true,
								},
								{ name: "مرات العمل", value: formatNumber(account.worked), inline: true },
								{
									name: "السرقات",
									value: `\u2705 ${account.robberySuccess} \u00b7 \u274c ${account.robberyFailed}`,
									inline: true,
								},
								{
									name: "عمليات السطو",
									value: `\u2705 ${account.heistSuccess} \u00b7 \u274c ${account.heistFailed}`,
									inline: true,
								},
								{ name: "مرات اللعب", value: formatNumber(account.gambled), inline: true },
								{
									name: "المنزل",
									value: account.house ? `${account.house.emoji} ${account.house.name}` : "None",
									inline: true,
								},
								{
									name: `Businesses (${account.businesses.length})`,
									value: account.businesses.map((entry) => `${entry.emoji} ${entry.name}`).join(", ") || "None",
									inline: true,
								},
								{ name: "الحيوان الأليف", value: petLine, inline: true },
								{
									name: "الحقيبة",
									value: account.inventory.length === 0 ? "Empty" : `${String(account.inventory.length)} أنواع البنود`,
									inline: true,
								},
								{ name: "تاريخ فتح الحساب", value: discordTime(account.createdAt, "D"), inline: true },
							],
							thumbnail: target.displayAvatarURL(),
						}),
					],
				});
			},
		},
		{
			name: "server",
			description: "Economy totals across this server.",
			async run(interaction) {
				const guild = inGuild(interaction);
				const totals = await getGuildTotals(guild.id);
				const icon = guild.iconURL();

				await reply(interaction, {
					embeds: [
						embed({
							category: "economy",
							title: `🏦 ${guild.name}اقتصادنا`,
							fields: [
								{ name: "الحسابات", value: formatNumber(totals.accounts), inline: true },
								{ name: "في المحافظ", value: formatNumber(totals.wallet), inline: true },
								{ name: "في البنوك", value: formatNumber(totals.bank), inline: true },
								{ name: "إجمالي التداول", value: formatNumber(totals.wallet + totals.bank), inline: true },
								{
									name: "متوسط الثروة",
									value: formatNumber(
										totals.accounts > 0 ? Math.round((totals.wallet + totals.bank) / totals.accounts) : 0,
									),
									inline: true,
								},
								{
									name: "الأغنى",
									value: totals.richest ? mentionOf(totals.richest.userId) : "لا أحد بعد",
									inline: true,
								},
							],
							...(icon === null ? {} : { thumbnail: icon }),
						}),
					],
				});
			},
		},
	],
});
