import { ButtonStyle, ChannelType } from "discord.js";
import { customId } from "@core/button";
import { channelSelect, row } from "@lib/discord/components.util";
import { type ContainerMessage } from "@lib/discord/discord.types";
import { channelValue, settingsScreen, statusDot, switchAction } from "@lib/settings/settingsScreen.util";
import { TEMP_VOICE_SETTINGS_ID } from "@lib/tempVoice/tempVoice.constants";
import { TEMP_VOICE_LOBBY_NAME, type TempVoiceSettings } from "@testify/shared";

export function tempVoiceSettingsPanel(settings: TempVoiceSettings, ownerId: string, note?: string): ContainerMessage {
	const status = settings.enabled
		? `${statusDot(true)} - الانضمام <#${settings.lobbyChannelId ?? ""}> يُصبح قناة خاصة بك.`
		: settings.lobbyChannelId === null
			? `${statusDot(false)} -اختر قاعة أدناه، أو قم بإعداد واحدة، ثم تشغيلها.`
			: `${statusDot(false)} -إنضمّي إلى الردهة لا يُفيدني بعد.`;

	return settingsScreen({
		id: TEMP_VOICE_SETTINGS_ID,
		ownerId,
		category: "community",
		title: "⁇  انضموا لخلق",
		status,
		...(note !== undefined ? { note } : {}),
		rows: [
			{ label: "قناة الانتظار", value: channelValue(settings.lobbyChannelId) },
			{
				label: "القنوات الجديدة تدخل",
				value: settings.categoryId === null ? "فئة الردهة الخاصة" : channelValue(settings.categoryId),
			},
			{
				label: "الاسم",
				value: `\`${settings.nameTemplate}\` — \`{user}\` becomes their name`,
				action: { action: "name", label: "تغيير" },
			},
			{
				label: "الأشخاص لكل قناة",
				value: settings.userLimit === 0 ? "بلا حد" : String(settings.userLimit),
				action: { action: "limit", label: "تغيير" },
			},
			{ label: "افتح الآن", value: String(settings.active) },
			...(settings.canManage
				? []
				: [
						{
							label: "لا أستطيع صنع قنوات",
							value: "Give me Manage Channels and Move Members, or nothing will happen in the lobby.",
						},
					]),
		],
		pickers: [
			{
				label: "قناة الانتظار",
				hint: "قناة الصوت الناس يشتركون للحصول على قناة خاصة بهم.",
				control: row(
					channelSelect({
						id: customId(TEMP_VOICE_SETTINGS_ID, "lobby", ownerId),
						placeholder: "قناة صوتية في القاعة",
						channelTypes: [ChannelType.GuildVoice],
						...(settings.lobbyChannelId === null ? {} : { defaultChannelIds: [settings.lobbyChannelId] }),
					}),
				),
			},
			{
				label: "فئة القنوات الجديدة",
				hint: "أتركها فارغة ووضعها بجانب الردهة.",
				control: row(
					channelSelect({
						id: customId(TEMP_VOICE_SETTINGS_ID, "category", ownerId),
						placeholder: "نفس الفئة التي يستخدمها المظاهرة",
						channelTypes: [ChannelType.GuildCategory],
						minValues: 0,
						...(settings.categoryId === null ? {} : { defaultChannelIds: [settings.categoryId] }),
					}),
				),
			},
		],
		actions: [
			switchAction(settings.enabled, settings.lobbyChannelId !== null),
			{
				action: "make-lobby",
				label: `" إصنع "${TEMP_VOICE_LOBBY_NAME}" الردهة`,
				style: ButtonStyle.Secondary,
				disabled: settings.lobbyChannelId !== null || !settings.canManage,
			},
		],
		footer:
			"كل قناة يتم حذفها بمجرد مغادرتها آخر عضو عندما يكون لدي إدارة الرتب، يمكن لمالكها إعادة تسميتها أو تعيين حددها.",
	});
}
