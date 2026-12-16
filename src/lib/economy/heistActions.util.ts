import { randomInt } from "node:crypto";
import {
	type ActionRowBuilder,
	ButtonStyle,
	type EmbedBuilder,
	type MessageActionRowComponentBuilder,
} from "discord.js";
import { ECONOMY } from "@config/constants";
import { customId } from "@core/button";
import { adjustWallet, debitWallet, incrementCounters, setCooldown } from "@database/repositories/economyRepository";
import { button, row } from "@lib/discord/components.util";
import { embed } from "@lib/discord/embeds.util";
import { HEIST_ID } from "@lib/economy/economy.constants";
import { type HeistState } from "@lib/economy/economy.types";
import { activeHeists } from "@lib/economy/heistState.util";
import { discordTime, formatNumber } from "@lib/format/format.util";

interface HeistPost {
	embeds: EmbedBuilder[];
	components?: ActionRowBuilder<MessageActionRowComponentBuilder>[];
}

/** The heist's own message while the crew forms: who is in, the stake, when it starts, and the buttons. */
export function heistForming(state: HeistState): HeistPost {
	const closesAt = state.startedAt + ECONOMY.heistJoinWindowMs;

	return {
		embeds: [
			embed({
				category: "economy",
				title: "-إنّهُ يُشكّل سرقة",
				description: `<@${state.leaderId}> هو جمع طاقم ${discordTime(closesAt, "R")}أو عندما يضغطون **ابدأ الآن**.`,
				fields: [
					{ name: "مبلغ المشاركة", value: `**${formatNumber(state.stake)}** each`, inline: true },
					{
						name: "الفريق",
						value: `${String(state.participants.size)} of ${String(ECONOMY.heistMaxPlayers)}`,
						inline: true,
					},
					{ name: "المتطلبات", value: `At least ${String(ECONOMY.heistMinPlayers)}`, inline: true },
					{ name: "أعضاء الفريق", value: [...state.participants].map((id) => `<@${id}>`).join(", ") },
				],
			}),
		],
		components: [
			row(
				button({ id: customId(HEIST_ID, "join", state.guildId), label: "انضموا إلى الطاقم", style: ButtonStyle.Success }),
				button({
					id: customId(HEIST_ID, "start", state.guildId, state.leaderId),
					label: "ابدأ الآن",
					style: ButtonStyle.Primary,
				}),
			),
		],
	};
}

/** Takes the server's heist out of the waiting list and plays it; nothing happens if it already started. */
export async function finishHeist(guildId: string, post: (message: HeistPost) => Promise<unknown>): Promise<void> {
	const heists = activeHeists();
	const state = heists.get(guildId);
	if (state === undefined) return;
	heists.delete(guildId);

	if (state.participants.size < ECONOMY.heistMinPlayers) {
		await post(calledOff(`لم يلتحق عدد كاف من الناس، السرقة تحتاج على الأقل ${String(ECONOMY.heistMinPlayers)}.`));
		return;
	}

	const paid: string[] = [];
	for (const userId of state.participants) {
		if (await debitWallet(state.guildId, userId, state.stake)) paid.push(userId);
	}

	if (paid.length < ECONOMY.heistMinPlayers) {
		for (const userId of paid) await adjustWallet(state.guildId, userId, state.stake);
		await post(calledOff("الكثير من الطاقم لم يتمكنوا من تغطية المحامى لذا تمّ إعادة جميعهم."));
		return;
	}

	// More people means better odds, capped so a full crew is not a guaranteed win.
	const chance = Math.min(0.75, 0.3 + paid.length * 0.08);
	const succeeded = Math.random() < chance;
	const pot = state.stake * paid.length;

	for (const userId of paid) {
		await setCooldown(state.guildId, userId, "heist", new Date());
		await incrementCounters(state.guildId, userId, succeeded ? { heistSuccess: 1 } : { heistFailed: 1 });
	}

	const crew = { name: "الفريق", value: paid.map((id) => `<@${id}>`).join(", ") };

	if (!succeeded) {
		await post({
			embeds: [
				embed({
					category: "economy",
					title: "-السرقة فشلت",
					description: `أمن القبض على الطاقم، وعباء **${formatNumber(pot)}** لقد رحل.`,
					fields: [{ name: "خسارة كل عضو", value: formatNumber(state.stake), inline: true }, crew],
				}),
			],
		});
		return;
	}

	const multiplier = 1.5 + randomInt(0, 100) / 100;
	const payout = Math.floor((pot * multiplier) / paid.length);

	for (const userId of paid) await adjustWallet(state.guildId, userId, payout);

	await post({
		embeds: [
			embed({
				category: "economy",
				title: "السرقة نجحت",
				description: `لقد هرب الطاقم **${formatNumber(payout * paid.length)}**.`,
				fields: [
					{ name: "حصة كل عضو", value: `**${formatNumber(payout)}**`, inline: true },
					{ name: "الربح لكل عضو", value: `+${formatNumber(payout - state.stake)}`, inline: true },
					crew,
				],
			}),
		],
	});
}

function calledOff(reason: string): HeistPost {
	return { embeds: [embed({ category: "economy", title: "تم إلغاء السرقة", description: reason })] };
}
