import { strings } from "@config/strings";
import { defineCommand, inGuild } from "@core/command";
import { UserFacingError } from "@core/errors";
import {
	adjustWallet,
	debitWallet,
	emptySlot,
	requireAccount,
	updatePet,
} from "@database/repositories/economyRepository";
import { embed, reply, successEmbed } from "@lib/discord";
import { balancesOf, decayValue, findPet, isPetRarity, PET_RARITIES, petStatus, shopScreen } from "@lib/economy";
import { discordTime, formatNumber, progressBar } from "@lib/format";

const GONE = "حبيبتك قد تم إعادة إيصالها إلى المنزل، لذا لا شيء تغير.";
const NO_PET = "ليس لديك حيوان أليف بعد، اعتمد واحداً مع `/pet shop`.";

export default defineCommand({
	name: "pet",
	description: "Looks after your pet. Adopt one from the shop.",
	category: "economy",
	guildOnly: true,
	subcommands: [
		{
			name: "shop",
			private: true,
			description: "Browse the pets for sale.",
			options: [
				{
					name: "rarity",
					description: "Which tier to browse.",
					type: "string",
					choices: PET_RARITIES.map((rarity) => ({ name: rarity, value: rarity })),
				},
			],
			async run(interaction) {
				const guild = inGuild(interaction);
				const rarity = interaction.options.getString("rarity") ?? "common";
				const account = await requireAccount(guild.id, interaction.user.id);

				await reply(
					interaction,
					shopScreen(
						{ section: "pets", ...(isPetRarity(rarity) ? { rarity } : {}) },
						balancesOf(account),
						interaction.user.id,
					),
				);
			},
		},
		{
			name: "rename",
			private: true,
			description: "Give your pet a name of your own.",
			options: [{ name: "name", description: "What to call it.", type: "string", required: true, maxLength: 32 }],
			async run(interaction) {
				const guild = inGuild(interaction);
				const account = await requireAccount(guild.id, interaction.user.id);
				const pet = account.pet;
				if (!pet?.petId) throw new UserFacingError(NO_PET);

				const name = interaction.options.getString("name", true).trim();
				if (name.length === 0) throw new UserFacingError("أعطيه اسم حقيقي.");

				if (!(await updatePet(guild.id, interaction.user.id, pet.petId, { name }))) throw new UserFacingError(GONE);
				await reply(interaction, { embeds: [successEmbed(`${pet.emoji ?? ""} الآن يُدعى **${name}**.`)] });
			},
		},
		{
			name: "rehome",
			private: true,
			description: "Rehome your pet for half of what you paid.",
			aliases: ["rehome"],
			async run(interaction) {
				const guild = inGuild(interaction);
				const account = await requireAccount(guild.id, interaction.user.id);
				const pet = account.pet;
				if (!pet?.petId) throw new UserFacingError("ليس لديك حيوان أليف لتعود إليه.");

				const species = findPet(pet.petId);
				const refund = Math.floor((species?.price ?? 0) / 2);

				if (!(await emptySlot(guild.id, interaction.user.id, "pet", pet.petId))) throw new UserFacingError(GONE);
				if (refund > 0) await adjustWallet(guild.id, interaction.user.id, refund);

				await reply(interaction, {
					embeds: [
						successEmbed(
							`${pet.emoji ?? ""} **${pet.name ?? "Your pet"}** لقد وجدت منزلاً جديداً **${formatNumber(refund)}**.`,
						),
					],
				});
			},
		},
		{
			name: "view",
			description: "Check on your pet.",
			async run(interaction) {
				const guild = inGuild(interaction);
				const account = await requireAccount(guild.id, interaction.user.id);
				const pet = account.pet;
				if (!pet?.petId) throw new UserFacingError(NO_PET);

				const happiness = decayValue(pet.happiness, pet.lastWalked);
				const hunger = decayValue(pet.hunger, pet.lastFed);
				const status = petStatus(happiness, hunger);
				const species = findPet(pet.petId);

				await reply(interaction, {
					embeds: [
						embed({
							category: "economy",
							title: `${pet.emoji ?? ""} ${pet.name ?? "Your pet"}`,
							description: `${status.emoji} **${status.mood}**`,
							fields: [
								{ name: "النوع", value: species?.name ?? pet.type ?? "Unknown", inline: true },
								{ name: "الندرة", value: species?.rarity ?? "Unknown", inline: true },
								{ name: "مكافأة الدخل", value: `+${species?.incomeBonus ?? 0}`, inline: true },
								{ name: "السعادة", value: `${progressBar(happiness, 100, 12)} ${happiness}%` },
								{ name: "الشبع", value: `${progressBar(hunger, 100, 12)} ${hunger}%` },
								{
									name: "تاريخ التبنّي",
									value: pet.purchasedAt ? discordTime(pet.purchasedAt, "R") : "Unknown",
									inline: true,
								},
							],
						}),
					],
				});
			},
		},
		{
			name: "feed",
			private: true,
			description: "Feed your pet.",
			async run(interaction) {
				const guild = inGuild(interaction);
				const account = await requireAccount(guild.id, interaction.user.id);
				const pet = account.pet;
				if (!pet?.petId) throw new UserFacingError(NO_PET);

				const species = findPet(pet.petId);
				const cost = species?.feedCost ?? 50;

				const paid = await debitWallet(guild.id, interaction.user.id, cost);
				if (!paid) throw new UserFacingError(strings.economy.insufficientWallet(cost - account.wallet));

				if (!(await updatePet(guild.id, interaction.user.id, pet.petId, { hunger: 100, lastFed: new Date() }))) {
					await adjustWallet(guild.id, interaction.user.id, cost);
					throw new UserFacingError(GONE);
				}

				await reply(interaction, {
					embeds: [
						successEmbed(`لقد أطعمت ${pet.emoji ?? ""} **${pet.name ?? "your pet"}** لـ **${formatNumber(cost)}**.`),
					],
				});
			},
		},
		{
			name: "walk",
			private: true,
			description: "Take your pet out and cheer it up.",
			async run(interaction) {
				const guild = inGuild(interaction);
				const account = await requireAccount(guild.id, interaction.user.id);
				const pet = account.pet;
				if (!pet?.petId) throw new UserFacingError(NO_PET);

				const species = findPet(pet.petId);
				const happiness = Math.min(
					100,
					decayValue(pet.happiness, pet.lastWalked) + (species?.happinessBoost ?? 2) * 10,
				);

				if (!(await updatePet(guild.id, interaction.user.id, pet.petId, { happiness, lastWalked: new Date() }))) {
					throw new UserFacingError(GONE);
				}

				await reply(interaction, {
					embeds: [
						successEmbed(
							`لقد أخذت ${pet.emoji ?? ""} **${pet.name ?? "your pet"}** الخروج السعادة الآن **${happiness}%**.`,
						),
					],
				});
			},
		},
	],
});
