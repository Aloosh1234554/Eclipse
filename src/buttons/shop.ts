import { type Guild } from "discord.js";
import { defineButton } from "@core/button";
import { UserFacingError } from "@core/errors";
import { type EconomyAccount } from "@database/models/economy.schema";
import {
	addBusiness,
	addInventoryItem,
	adjustWallet,
	debitWallet,
	emptySlot,
	fillSlot,
	requireAccount,
	setFields,
} from "@database/repositories/economyRepository";
import {
	type Balances,
	balancesOf,
	buyShopRole,
	decodeShopState,
	findBusiness,
	findEntry,
	findHouse,
	findJob,
	findPet,
	findShopItem,
	sellConfirmScreen,
	SHOP_ID,
	shopScreen,
	type ShopState,
	rolesForSale,
} from "@lib/economy";
import { formatNumber } from "@lib/format";

/** The roles on sale are read with every screen, since a role can be moved or deleted while the shop is open. */
async function balancesFor(guild: Guild, userId: string, account: EconomyAccount): Promise<Balances> {
	const member = await guild.members.fetch(userId).catch(() => null);
	return balancesOf(account, await rolesForSale(guild, member));
}

async function purchase(state: ShopState, guild: Guild, userId: string, account: EconomyAccount): Promise<string> {
	const id = state.selectedId ?? "";
	const guildId = guild.id;

	switch (state.section) {
		case "houses": {
			const house = findHouse(id);
			if (!house) throw new UserFacingError("هذا المنزل لم يعد للبيع.");
			if (account.house !== null) throw new UserFacingError("أنتِ تملكين منزلاً، ابيعه أولاً.");

			if (!(await debitWallet(guildId, userId, house.price))) {
				throw new UserFacingError("لا يمكنك تحمل ذلك بعد الآن.");
			}

			const moved = await fillSlot(guildId, userId, "house", {
				houseId: house.id,
				name: house.name,
				emoji: house.emoji,
				value: house.price,
				purchasedAt: new Date(),
			});
			if (!moved) {
				await adjustWallet(guildId, userId, house.price);
				throw new UserFacingError("أنت تملك بالفعل منزل، لذا ذهب مالك مرة أخرى.");
			}

			return `لقد اشتريت ${house.emoji} **${house.name}**.`;
		}

		case "businesses": {
			const business = findBusiness(id);
			if (!business) throw new UserFacingError("هذا العمل لم يعد للبيع.");
			if (account.businesses.some((owned) => owned.businessId === business.id)) {
				throw new UserFacingError("أنتِ بالفعل مالك تلك الأعمال.");
			}

			if (!(await debitWallet(guildId, userId, business.price))) {
				throw new UserFacingError("لا يمكنك تحمل ذلك بعد الآن.");
			}

			const added = await addBusiness(guildId, userId, {
				businessId: business.id,
				name: business.name,
				emoji: business.emoji,
				level: 1,
				income: business.income,
				purchasedAt: new Date(),
				lastCollected: null,
			});
			if (!added) {
				await adjustWallet(guildId, userId, business.price);
				throw new UserFacingError("أنتِ تملكين ذلك العمل بالفعل، لذا فقد عادت أموالك.");
			}

			return `لقد اشتريت ${business.emoji} **${business.name}**.`;
		}

		case "jobs": {
			const job = findJob(id);
			if (!job) throw new UserFacingError("هذه الوظيفة لم تعد تعمل.");

			const owned = account.inventory.filter((entry) => entry.quantity > 0).map((entry) => entry.itemId);
			const missing = job.requirements.filter((required) => !owned.includes(required));
			if (missing.length > 0) throw new UserFacingError(`ما زلت بحاجة: ${missing.join(", ")}.`);

			await setFields(guildId, userId, { job: job.name, jobLevel: 1 });
			return `أنت الآن ${job.emoji} **${job.name}**.`;
		}

		case "pets": {
			const pet = findPet(id);
			if (!pet) throw new UserFacingError("هذا الحيوان المفضل لم يعد متاحاً.");
			if (account.pet !== null) throw new UserFacingError("لديك حيوان أليف، إعادة إعطائه أولاً.");

			if (!(await debitWallet(guildId, userId, pet.price))) {
				throw new UserFacingError("لا يمكنك تحمل ذلك بعد الآن.");
			}

			const adopted = await fillSlot(guildId, userId, "pet", {
				petId: pet.id,
				name: pet.name,
				type: pet.name,
				emoji: pet.emoji,
				happiness: 100,
				hunger: 100,
				purchasedAt: new Date(),
				lastFed: null,
				lastWalked: null,
			});
			if (!adopted) {
				await adjustWallet(guildId, userId, pet.price);
				throw new UserFacingError("لديك حيوان أليف بالفعل، لذا فلقد عاد مالك.");
			}

			return `لقد اعتدت ${pet.emoji} **${pet.name}**- إعتني به \`/pet view\`.`;
		}

		case "items": {
			const item = findShopItem(id);
			if (!item) throw new UserFacingError("هذا العنصر لم يعد للبيع.");

			if (!(await debitWallet(guildId, userId, item.price))) {
				throw new UserFacingError("لا يمكنك تحمل ذلك بعد الآن.");
			}

			await addInventoryItem(guildId, userId, {
				itemId: item.id,
				name: item.name,
				emoji: item.emoji,
				quantity: 1,
			});

			return `Bought ${item.emoji} **${item.name}** for **${formatNumber(item.price)}**.`;
		}

		case "roles": {
			const member = await guild.members.fetch(userId).catch(() => null);
			if (member === null) throw new UserFacingError("لم تعد في هذا السيرفر.");
			return buyShopRole(guild, member, id);
		}
	}
}

export default defineButton({
	id: SHOP_ID,
	ownerOnly: true,

	async run(interaction, context) {
		const guild = interaction.guild;
		if (guild === null) return;

		const guildId = guild.id;
		const userId = interaction.user.id;
		const state = decodeShopState(context.args);

		if (context.action === "pick" && interaction.isStringSelectMenu()) {
			const [picked] = interaction.values;
			await interaction.update(
				shopScreen(
					{ ...state, ...(picked !== undefined ? { selectedId: picked } : {}) },
					await balancesFor(guild, userId, await requireAccount(guildId, userId)),
					userId,
				),
			);
			return;
		}

		if (!interaction.isButton()) return;

		if (context.action === "nav" || context.action === "page") {
			const { selectedId: _cleared, ...withoutSelection } = state;
			await interaction.update(
				shopScreen(withoutSelection, await balancesFor(guild, userId, await requireAccount(guildId, userId)), userId),
			);
			return;
		}

		if (context.action === "sell") {
			const account = await requireAccount(guildId, userId);
			if (account.house === null) throw new UserFacingError("أنت لا تملك منزل.");

			const balances = await balancesFor(guild, userId, account);
			const entry = findEntry({ section: "houses" }, balances, state.selectedId ?? "");
			if (!entry) throw new UserFacingError("هذا ليس شيئاً يخصك.");

			await interaction.update(sellConfirmScreen(entry, balances, userId, state));
			return;
		}

		if (context.action === "sell-no") {
			await interaction.update(
				shopScreen(
					{ section: "houses", ...(state.from ? { from: state.from } : {}) },
					await balancesFor(guild, userId, await requireAccount(guildId, userId)),
					userId,
				),
			);
			return;
		}

		if (context.action === "sell-yes") {
			const account = await requireAccount(guildId, userId);
			if (account.house === null) throw new UserFacingError("أنت لا تملك منزل.");

			const refund = Math.floor(account.house.value / 2);
			const name = account.house.name;

			if (!(await emptySlot(guildId, userId, "house", account.house.houseId))) {
				throw new UserFacingError("لقد بيع هذا المنزل بالفعل.");
			}
			await adjustWallet(guildId, userId, refund);

			const updated = await requireAccount(guildId, userId);
			await interaction.update(
				shopScreen(
					{ section: "houses", ...(state.from ? { from: state.from } : {}) },
					await balancesFor(guild, userId, updated),
					userId,
					`Sold **${name}** for **${formatNumber(refund)}**.`,
				),
			);
			return;
		}

		if (context.action !== "buy") return;

		const account = await requireAccount(guildId, userId);

		// Re-checked, since the money may have been spent after the screen rendered.
		const entry = findEntry(state, await balancesFor(guild, userId, account), state.selectedId ?? "");
		if (entry?.blocked !== undefined) throw new UserFacingError(entry.blocked);

		const message = await purchase(state, guild, userId, account);
		const updated = await requireAccount(guildId, userId);

		await interaction.update(
			shopScreen(
				{ section: state.section, ...(state.from ? { from: state.from } : {}) },
				await balancesFor(guild, userId, updated),
				userId,
				message,
			),
		);
	},
});
