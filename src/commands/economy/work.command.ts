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
import { findJob } from "@lib/economy";
import { discordTime, formatDuration, formatNumber } from "@lib/format";
import { atRate } from "@testify/shared";

const SCENARIOS = [
	"لقد قمت بتغطية نوبة ولم يلاحظ أحد أنك على هاتفك.",
	"لقد قمت بإصلاح آلة القهوة و الجميع تعاملك كبطل.",
	"أنتِ أنهيتِ عملًا عاجلًا قبل الموعد المحدد.",
	"لقد تمكنت من التخلص من الخلفية و حصلت على مكافأة صغيرة.",
	"لقد عملت مرتين ولم تندم على شيء.",
];

export default defineCommand({
	name: "work",
	description: "Works a shift for money.",
	category: "economy",
	private: true,
	guildOnly: true,

	async run(interaction) {
		const guild = inGuild(interaction);
		const account = await getOrCreateAccount(guild.id, interaction.user.id);
		const now = Date.now();

		if (account.lastWorked !== null) {
			const readyAt = account.lastWorked.getTime() + ECONOMY_COOLDOWNS.work;
			if (now < readyAt) {
				throw new UserFacingError(`مازلت متعب حاول مرة أخرى **${formatDuration(readyAt - now)}**.`);
			}
		}

		if (!(await claimCooldown(guild.id, interaction.user.id, "work", account.lastWorked, new Date(now)))) {
			throw new UserFacingError("لقد بدأتِ فقط نوبتك.");
		}

		const job = findJob(account.job.toLowerCase().replace(/\s+/g, "_"));
		const base = job?.basePay ?? randomInt(ECONOMY.workMinPay, ECONOMY.workMaxPay + 1);
		const bonus = Math.floor(base * 0.1 * account.jobLevel);
		const pay = atRate(base + bonus, (await getTuning(guild.id)).payRate);

		await adjustWallet(guild.id, interaction.user.id, pay);
		await incrementCounters(guild.id, interaction.user.id, { worked: 1, hoursWorked: 1 });

		await reply(interaction, {
			embeds: [
				embed({
					category: "economy",
					title: `${job?.emoji ?? "\u{1f4bc}"} ${job?.name ?? "Odd jobs"}`,
					description: `${SCENARIOS[randomInt(SCENARIOS.length)]}\n\nYou earned **${formatNumber(pay)}**.`,
					fields: [
						{ name: "الأجر الأساسي", value: formatNumber(base), inline: true },
						{ name: "مكافأة المستوى", value: formatNumber(bonus), inline: true },
						{ name: "الدوام القادم", value: discordTime(now + ECONOMY_COOLDOWNS.work, "R"), inline: true },
					],
				}),
			],
		});
	},
});
