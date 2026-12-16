import { ButtonStyle } from "discord.js";
import { customId } from "@core/button";
import { type StoredConversation } from "@database/repositories/modmailRepository";
import { button, channelSelect, option, roleSelect, row, select } from "@lib/discord/components.util";
import { container, containerMessage, divider, text } from "@lib/discord/containers.util";
import { type ContainerMessage, type ContainerPart } from "@lib/discord/discord.types";
import { blockquote, discordTime } from "@lib/format/format.util";
import { MODMAIL_ID, MODMAIL_SETTINGS_ID } from "@lib/modmail/modmail.constants";
import { settingsScreen, statusDot, switchAction } from "@lib/settings/settingsScreen.util";
import { MODMAIL_NOTE_PREFIX, type ModmailSettings } from "@testify/shared";

/** The thread's name in the staff channel, inside Discord's 100 characters. */
export function threadName(username: string): string {
	return `📬 ${username}`.slice(0, 100);
}

/** The first post in a conversation's thread, carrying what the member wrote and the Close button. */
export function openingPost(
	conversation: StoredConversation,
	firstMessage: string,
	pingRoleId: string | null,
): ContainerMessage {
	const ping = pingRoleId === null ? "" : `<@&${pingRoleId}> `;
	const parts: ContainerPart[] = [
		text(`##  ⁇  رسالة مود
${ping}<@${conversation.userId}> (${conversation.username}) · ${conversation.userId}`),
		text(blockquote(firstMessage)),
		divider(),
		text(
			`-# كل ما تكتبيه في هذا الخيط يتم إرساله إليهم، باستثناء رسالة تبدأ بـ \`${MODMAIL_NOTE_PREFIX}\`، والتي تبقى هنا ${discordTime(conversation.createdAt, "R")}.`,
		),
		row(button({ id: customId(MODMAIL_ID, "close", conversation.id), label: "إغلاق", style: ButtonStyle.Danger })),
	];

	return containerMessage(container({ category: "moderation", parts }));
}

/** `/modmail open`: the button that opens the form, because a prefix command cannot show one. */
export function writePanel(guildName: string, guildId: string, userId: string): ContainerMessage {
	return containerMessage(
		container({
			category: "moderation",
			parts: [
				text(
					`** * اكتب إلى موظفي ${guildName}
فقط يقرأونها، أجوباتهم تأتي إليك في رسالة مباشرة، وكل ما ترسلني إليه يعود إليهم حتى يغلق أحدكم عليه.`,
				),
				row(button({ id: customId(MODMAIL_ID, "write", guildId, userId), label: "اكتب إلى الموظفين", emoji: "✏️" })),
			],
		}),
	);
}

/** Offered in a direct message to somebody with nothing open who shares servers that take mod mail. */
export function offerPanel(servers: readonly { id: string; name: string }[], userId: string): ContainerMessage {
	return containerMessage(
		container({
			category: "moderation",
			parts: [
				text(
					"##  ⁇  كتابة إلى موظفي السيرفر؟\nاختر السيرفر و اكتب رسالتك موظفيها يحصلون عليها في خيط خاص، و ردودهم تعود هنا.",
				),
				row(
					select({
						id: customId(MODMAIL_ID, "pick", userId),
						placeholder: "اختر سيرفراً…",
						options: servers.map((server) => option({ label: server.name.slice(0, 100), value: server.id })),
					}),
				),
			],
		}),
	);
}

/** Sent to the member once a conversation opens, with their own way to close it. */
export function openedNotice(guildName: string, conversationId: string, userId: string): ContainerMessage {
	return containerMessage(
		container({
			category: "moderation",
			parts: [
				text(
					`##  ⁇  أرسلت إلى موظفي ${guildName}
كل ما ترسلني إليه الآن يذهب إليهم، وردائهم تعود إلى هنا، حتى يغلق أحدكم ذلك.`,
				),
				row(
					button({
						id: customId(MODMAIL_ID, "close-own", conversationId, userId),
						label: "إغلاق",
						style: ButtonStyle.Secondary,
					}),
				),
			],
		}),
	);
}

/** What the member's own Close leaves; a Components V2 message can only be edited into another. */
export function closedNotice(): ContainerMessage {
	return containerMessage(
		container({
			category: "moderation",
			parts: [text("إغلاق، اكتب لي مرة أخرى عندما تريد أن تبدأ واحدة جديدة.")],
		}),
	);
}

/** How a staff reply is signed in the member's direct messages. */
export function staffSignature(guildName: string, staffName: string, anonymous: boolean): string {
	return anonymous ? `**موظفي ${guildName}**` : `**${staffName}** · موظفي ${guildName}`;
}

/** `/modmail settings`: the switch, the channel threads are made in, who is pinged and how replies are signed. */
export function modmailSettingsPanel(settings: ModmailSettings, ownerId: string, note?: string): ContainerMessage {
	const status = settings.enabled
		? `${statusDot(true)} - يمكن للأعضاء كتابة رسائل إلى الموظفين، في أشرطة <#${settings.channelId ?? ""}>.`
		: settings.channelId === null
			? `${statusDot(false)} -اختر قناة أسفل، ثم تشغيلها.`
			: `${statusDot(false)} - لا يستطيع الأعضاء كتابة رسائل إلى الموظفين بعد.`;

	return settingsScreen({
		id: MODMAIL_SETTINGS_ID,
		ownerId,
		category: "moderation",
		title: "⁇  رسائل مود",
		status,
		...(note !== undefined ? { note } : {}),
		rows: [
			{ label: "محادثات مفتوحة", value: String(settings.open) },
			...(settings.channelId !== null && !settings.canUse
				? [
						{
							label: "لا أستطيع العمل هناك",
							value: "Let me send messages, create public threads and manage threads in that channel.",
						},
					]
				: []),
		],
		pickers: [
			{
				label: "الخيوط تدخل",
				hint: "كل محادثة تحصل على خيط هنا، أبق القناة إلى الموظفين.",
				control: row(
					channelSelect({
						id: customId(MODMAIL_SETTINGS_ID, "channel", ownerId),
						placeholder: "قناة لرسائل التغييرات",
						...(settings.channelId === null ? {} : { defaultChannelIds: [settings.channelId] }),
					}),
				),
			},
			{
				label: "إرسال الصوت عندما يفتح أحد",
				hint: "أتركها فارغة لأحد.",
				control: row(
					roleSelect({
						id: customId(MODMAIL_SETTINGS_ID, "ping", ownerId),
						placeholder: "لا أحد",
						minValues: 0,
						...(settings.pingRoleId === null ? {} : { defaultRoleIds: [settings.pingRoleId] }),
					}),
				),
			},
			{
				label: "الردود توقيع",
				control: row(
					select({
						id: customId(MODMAIL_SETTINGS_ID, "signed", ownerId),
						options: [
							option({ label: "مع اسم الموظف", value: "named", selected: !settings.anonymous }),
							option({ label: "كموظفي السيرفر", value: "anonymous", selected: settings.anonymous }),
						],
					}),
				),
			},
		],
		actions: [switchAction(settings.enabled, settings.channelId !== null)],
		footer: "يبدأ الأعضاء /modmail أو بإرسال رسائل لي مباشرةً، يجب على الموظفين إدارة الرسائل لإغلاق واحدة.",
	});
}
