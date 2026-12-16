import { ButtonStyle } from "discord.js";
import { customId } from "@core/button";
import { option, row, select } from "@lib/discord/components.util";
import { type ContainerMessage } from "@lib/discord/discord.types";
import { TUNING_PANEL_ID } from "@lib/economy/economy.constants";
import { formatDurationLong, formatNumber } from "@lib/format/format.util";
import { settingsScreen } from "@lib/settings/settingsScreen.util";
import { type ServerTuning, TUNING_RATES, XP_COOLDOWN_SECONDS } from "@testify/shared";

function rateSelect(action: string, current: number, ownerId: string, describe: (rate: number) => string) {
	return row(
		select({
			id: customId(TUNING_PANEL_ID, action, ownerId),
			options: TUNING_RATES.map((rate) =>
				option({ label: describe(rate), value: String(rate), selected: rate === current }),
			),
		}),
	);
}

/** `/economy settings`: pay, starting money, robbing and the XP rate, each applied on the press. */
export function tuningPanel(tuning: ServerTuning, ownerId: string, note?: string): ContainerMessage {
	return settingsScreen({
		id: TUNING_PANEL_ID,
		ownerId,
		category: "economy",
		title: "⁇ ️ الاقتصاد و معدلات XP",
		status: "How this server's money and XP differ from the bot's own numbers.",
		...(note !== undefined ? { note } : {}),
		rows: [
			{
				label: "الحسابات الجديدة تبدأ",
				value: formatNumber(tuning.startingWallet),
				action: { action: "wallet", label: "تغيير", style: ButtonStyle.Secondary },
			},
			{
				label: "سرقة",
				value: tuning.robbing ? "على - الأعضاء يمكن `/rob` بعضهم البعض" : "Off",
				action: {
					action: "robbing",
					label: tuning.robbing ? "تعطيل" : "تفعيل",
					style: tuning.robbing ? ButtonStyle.Danger : ButtonStyle.Success,
				},
			},
		],
		pickers: [
			{
				label: "دفع",
				hint: "المقاييس /daily, /work و /beg.",
				control: rateSelect("pay", tuning.payRate, ownerId, (rate) => `${String(rate)}% من الراتب المعتاد`),
			},
			{
				label: "XP",
				hint: "يُقيّم XP كل رسالة تحصل عليها، قبل أي دور تعزيز.",
				control: rateSelect("xp", tuning.xpRate, ownerId, (rate) => `${String(rate)}% من XP المعتاد`),
			},
			{
				label: "التبريد XP",
				hint: "كم من الوقت بعد رسالة واحدة يمكن للآخر أن يحصل على XP.",
				control: row(
					select({
						id: customId(TUNING_PANEL_ID, "cooldown", ownerId),
						options: XP_COOLDOWN_SECONDS.map((seconds) =>
							option({
								label: formatDurationLong(seconds * 1_000),
								value: String(seconds),
								selected: seconds === tuning.xpCooldownSeconds,
							}),
						),
					}),
				),
			},
		],
		footer: "يطبق مبلغ بدائي جديد على الحسابات المفتوحة من الآن فصاعداً.",
	});
}
