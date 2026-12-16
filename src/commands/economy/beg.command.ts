import { randomInt } from "node:crypto";
import { ECONOMY, ECONOMY_COOLDOWNS } from "@config/constants";
import { defineCommand, inGuild } from "@core/command";
import { UserFacingError } from "@core/errors";
import {
	adjustWallet,
	claimCooldown,
	getOrCreateAccount,
	incrementCounters,
} from "@database/repositories/economyRepository";
import { getTuning } from "@database/repositories/tuningRepository";
import { embed, reply } from "@lib/discord";
import { formatDuration, formatNumber } from "@lib/format";
import { atRate } from "@testify/shared";

export default defineCommand({
	name: "beg",
	description: "Asks strangers for spare change.",
	category: "economy",
	private: true,
	guildOnly: true,

	async run(interaction) {
		const guild = inGuild(interaction);
		const account = await getOrCreateAccount(guild.id, interaction.user.id);
		const now = Date.now();

		if (account.lastBegged !== null) {
			const readyAt = account.lastBegged.getTime() + ECONOMY_COOLDOWNS.beg;
			if (now < readyAt) {
				throw new UserFacingError(`توقف، حاول مرة أخرى **${formatDuration(readyAt - now)}**.`);
			}
		}

		if (!(await claimCooldown(guild.id, interaction.user.id, "beg", account.lastBegged, new Date(now)))) {
			throw new UserFacingError("لقد سألت للتو، أعطني بعض الدقائق.");
		}

		const amount = atRate(randomInt(ECONOMY.begMin, ECONOMY.begMax + 1), (await getTuning(guild.id)).payRate);
		if (amount > 0) await adjustWallet(guild.id, interaction.user.id, amount);
		await incrementCounters(guild.id, interaction.user.id, { begged: 1 });

		await reply(interaction, {
			embeds: [
				embed({
					category: "economy",
					title: "🙏 التوسل",
					description:
						amount > 0
							? `أحدهم شعر بالشفقة عليك وقدم لك **${formatNumber(amount)}**.`
							: "لم يعطيك أحد شيئاً حظاً أفضل في المرة القادمة.",
					footer: `يمكنك التوسل مرة أخرى ${formatDuration(ECONOMY_COOLDOWNS.beg)}.`,
				}),
			],
		});
	},
});
