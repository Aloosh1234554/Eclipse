import { ButtonStyle } from "discord.js";
import { customId } from "@core/button";
import { CASINO_SETTINGS_ID } from "@lib/casino/casino.constants";
import {
	CASINO_GAME_EMOJI,
	CASINO_GAME_LABELS,
	CASINO_GAMES,
	CASINO_LIMITS,
	limitsLine,
} from "@lib/casino/casinoSettings.util";
import { COINFLIP_RETURN, DICE_RETURNS } from "@lib/casino/chance.util";
import { HILO_EDGE } from "@lib/casino/hilo.util";
import { slotsReturnToPlayer } from "@lib/casino/slots.util";
import { button, row } from "@lib/discord/components.util";
import { container, containerMessage, divider, text } from "@lib/discord/containers.util";
import { type ContainerMessage, type ContainerPart } from "@lib/discord/discord.types";
import { formatNumber } from "@lib/format/format.util";
import { type CasinoGame, type CasinoSettings } from "@testify/shared";

/** The casino's switch, its games and its limits, applied the moment each control is used. */

export function casinoSettingsPanel(settings: CasinoSettings, userId: string, note?: string): ContainerMessage {
	const parts: ContainerPart[] = [text("##  ⁇  إعدادات الكازينو")];
	if (note !== undefined) parts.push(text(`-# ${note}`));

	parts.push(
		text(
			settings.enabled
				? "**-أفتح.** أي شخص لديه حساب اقتصادي يمكنه اللعب بمحفظته هنا."
				: "**-غلق.** كل لعبة كازينو ترفض هنا حتى يتم فتحها مرة أخرى.",
		),
		row(
			button({
				id: customId(CASINO_SETTINGS_ID, settings.enabled ? "close" : "open", userId),
				label: settings.enabled ? "أغلق الكازينو" : "افتح الكازينو",
				emoji: settings.enabled ? "🚫" : "✅",
				style: settings.enabled ? ButtonStyle.Danger : ButtonStyle.Success,
			}),
		),
		divider(),
		text("###  ⁇  الألعاب\nاضغط على لعبة لتشغيلها أو إيقافها."),
	);

	const gameButton = (game: CasinoGame): ReturnType<typeof button> =>
		button({
			id: customId(CASINO_SETTINGS_ID, "game", game, userId),
			label: CASINO_GAME_LABELS[game],
			emoji: settings.games[game] ? CASINO_GAME_EMOJI[game] : "🚫",
			style: settings.games[game] ? ButtonStyle.Success : ButtonStyle.Secondary,
			disabled: !settings.enabled,
		});

	parts.push(
		row(...CASINO_GAMES.slice(0, 3).map(gameButton)),
		row(...CASINO_GAMES.slice(3).map(gameButton)),
		divider(),
		text(`###  ⁇  حدود الرهان
${limitsLine(settings)}`),
		row(
			button({
				id: customId(CASINO_SETTINGS_ID, "limits", userId),
				label: "تغيير الحدود",
				emoji: "✏️",
				style: ButtonStyle.Secondary,
			}),
		),
	);

	return containerMessage(container({ category: "casino", parts }));
}

/** Reads the limits form: a blank largest bet means no ceiling. */
export function parseLimits(
	min: string,
	max: string,
): { ok: true; minBet: number; maxBet: number | null } | { ok: false; reason: string } {
	const whole = (raw: string): number | null => {
		const value = Number(raw.trim().replace(/[,_\s]/g, ""));
		return Number.isInteger(value) && value >= CASINO_LIMITS.minBet && value <= CASINO_LIMITS.maxBet ? value : null;
	};
	const range = `عدد كامل من ${formatNumber(CASINO_LIMITS.minBet)} إلى ${formatNumber(CASINO_LIMITS.maxBet)}`;

	const minBet = whole(min);
	if (minBet === null) return { ok: false, reason: `أصغر رهان يجب أن يكون ${range}.` };

	if (max.trim() === "") return { ok: true, minBet, maxBet: null };

	const maxBet = whole(max);
	if (maxBet === null) return { ok: false, reason: `أكبر رهان يجب أن يكون ${range}أو تركها فارغة بلا حدود.` };

	return { ok: true, minBet, maxBet };
}

const percent = (fraction: number): string => `${(fraction * 100).toFixed(1)}%`;

/** What each game pays and keeps, so a player can see the odds before sitting down. */
export function casinoLobby(settings: CasinoSettings): ContainerMessage {
	const lines: Record<CasinoGame, string> = {
		roulette:
			"صفر واحد، الرقم يدفع 35 إلى 1، أو العشرة أو العمود 2 إلى 1, الأحمر، الأسود، العشوائية، المزدوجة، المنخفضة والعالية.",
		blackjack: "التاجر يقف على كل 17 بطاقة، والطاقة الطبيعية تدفع 3 إلى 2 ويمكنك مضاعفة على أول بطاقتين.",
		slots: `ثلاث حلقات، ثلاثة ألماس تدفع 500×، والآلة تعود ${percent(slotsReturnToPlayer())} مع مرور الوقت.`,
		hilo: `اتصل بالبطاقة التالية أعلى أو أقل كل مكالمة صحيحة تدفع احتمالاتها أقل ${percent(1 - HILO_EDGE)}-أخرج المال في أي وقت.`,
		coinflip: `اتصل بها، الاتصال الصحيح يدفع ${COINFLIP_RETURN}× رهانك.`,
		dice: `اثنان من الارقام تحت أو فوق 7 يدفع ${DICE_RETURNS.under}×، بالضبط 7 يدفع ${DICE_RETURNS.seven}×.`,
	};

	const parts: ContainerPart[] = [
		text("الكازينو"),
		text(
			settings.enabled
				? "كل رهان يأتي مباشرة من محفظتك، وكل فوز يعود مباشرة."
				: "**الكازينو مغلق في هذا السيرفر.**",
		),
		divider(),
		...CASINO_GAMES.map((game) =>
			text(
				`**${CASINO_GAME_EMOJI[game]} ${CASINO_GAME_LABELS[game]}**${settings.games[game] ? "" : " · switched off here"}\n${lines[game]}`,
			),
		),
		divider(),
		text(limitsLine(settings)),
	];

	return containerMessage(container({ category: "casino", parts }));
}
