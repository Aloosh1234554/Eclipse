import { ButtonStyle } from "discord.js";
import { customId } from "@core/button";
import { channelSelect, row } from "@lib/discord/components.util";
import { type ContainerMessage } from "@lib/discord/discord.types";
import { formatNumber } from "@lib/format/format.util";
import { COUNTING_PANEL_ID } from "@lib/settings/settings.constants";
import { type CountingPanelState } from "@lib/settings/settings.types";
import { channelValue, settingsScreen } from "@lib/settings/settingsScreen.util";

/** The counting game, configured from one screen rather than four subcommands. */

export function countingPanel(state: CountingPanelState, ownerId: string): ContainerMessage {
	const off = state.channelId === null;

	return settingsScreen({
		id: COUNTING_PANEL_ID,
		ownerId,
		category: "settings",
		title: "⁇  العد",
		status: off
			? "لا تعمل بعد، اختر قناة ويمكن لأعضاء البدء في العد من **1**."
			: `أعضاء العدد ${channelValue(state.channelId)}.`,
		...(state.note !== undefined ? { note: state.note } : {}),
		rows: off
			? []
			: [
					{ label: "الرقم التالي", value: formatNumber(state.count + 1), action: { action: "reset", label: "إعادة ضبط" } },
					{
						label: "الهدف",
						value: formatNumber(state.goal),
						action: { action: "goal", label: "تغيير" },
					},
				],
		pickers: [
			{
				label: "قناة العدّ",
				hint: "حيث يتساوي العضوين، تحريكها يبقي الرقم الحالي.",
				control: row(
					channelSelect({
						id: customId(COUNTING_PANEL_ID, "channel", ownerId),
						placeholder: off ? "إعتمد على.." : "تحركي في مكان آخر",
						...(state.channelId !== null ? { defaultChannelIds: [state.channelId] } : {}),
					}),
				),
			},
		],
		actions: [{ action: "off", label: "تعطيل", style: ButtonStyle.Danger, disabled: off }],
		footer: "لا أحد يستطيع أن يعد مرتين على التوالي، و الرقم الخطأ يعيد الجميع إلى 1.",
	});
}
