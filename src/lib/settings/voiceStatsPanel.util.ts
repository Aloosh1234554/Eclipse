import { ButtonStyle, ChannelType } from "discord.js";
import { customId } from "@core/button";
import { channelSelect, row } from "@lib/discord/components.util";
import { type ContainerMessage } from "@lib/discord/discord.types";
import { VOICESTATS_PANEL_ID } from "@lib/settings/settings.constants";
import { type VoiceStatsPanelState } from "@lib/settings/settings.types";
import { channelValue, settingsScreen } from "@lib/settings/settingsScreen.util";

/** Live member and bot counts in voice channel names, from one screen. */

/** Voice channels only: the count is the channel's name, and text names cannot show it. */
const VOICE_TYPES = [ChannelType.GuildVoice, ChannelType.GuildStageVoice];

export function voiceStatsPanel(state: VoiceStatsPanelState, ownerId: string): ContainerMessage {
	const off = state.memberChannelId === null && state.botChannelId === null;

	return settingsScreen({
		id: VOICESTATS_PANEL_ID,
		ownerId,
		category: "settings",
		title: "⁇  معدادات الصوت",
		status: off
			? "لا يوجد عدادات بعد إختار قناة صوتية وسأحافظ على تحديث اسمها."
			: "يتم إعادة كتابة أسماء القنوات أدناه في كل مرة تغير فيها العد.",
		...(state.note !== undefined ? { note: state.note } : {}),
		rows: off
			? []
			: [
					{ label: "الأعضاء", value: channelValue(state.memberChannelId) },
					{ label: "البوتات", value: channelValue(state.botChannelId) },
				],
		pickers: [
			{
				label: "⁇  العداد الأعضاء",
				hint: "هذه القناة تم تغيير اسمها إلى عدد الأعضاء.",
				control: row(
					channelSelect({
						id: customId(VOICESTATS_PANEL_ID, "members", ownerId),
						placeholder: "قناة صوتية لعدد الأعضاء..",
						channelTypes: VOICE_TYPES,
						minValues: 0,
						...(state.memberChannelId !== null ? { defaultChannelIds: [state.memberChannelId] } : {}),
					}),
				),
			},
			{
				label: "⁇  عداد البوت",
				hint: "هذا هو الذي تم تغيير اسمه إلى عدد الآليات الموجودة في السيرفر.",
				control: row(
					channelSelect({
						id: customId(VOICESTATS_PANEL_ID, "bots", ownerId),
						placeholder: "قناة صوتية لعد من البوتات",
						channelTypes: VOICE_TYPES,
						minValues: 0,
						...(state.botChannelId !== null ? { defaultChannelIds: [state.botChannelId] } : {}),
					}),
				),
			},
		],
		actions: [
			{ action: "refresh", label: "تحديث الآن", disabled: off },
			{ action: "off", label: "تعطيل", style: ButtonStyle.Danger, disabled: off },
		],
		footer: "تفرق معدل التفاوت يحد من إعادة تسمية القناة إلى مرتين كل 10 دقائق، لذا الاحتسابات تتأخر قليلاً.",
	});
}
