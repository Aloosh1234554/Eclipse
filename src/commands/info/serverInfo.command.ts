import { ChannelType, GuildExplicitContentFilter, GuildNSFWLevel, GuildVerificationLevel } from "discord.js";
import { defineCommand, inGuild } from "@core/command";
import { getCardDesign } from "@database/repositories/commandToggleRepository";
import { canAttachCard, renderIdentity } from "@lib/canvas";
import { embed, reply } from "@lib/discord";
import { discordTime, formatNumber, titleCase, truncate } from "@lib/format";

const TEXT_TYPES = [ChannelType.GuildText, ChannelType.GuildAnnouncement, ChannelType.GuildForum];
const VOICE_TYPES = [ChannelType.GuildVoice, ChannelType.GuildStageVoice];
const THREAD_TYPES = [ChannelType.PublicThread, ChannelType.PrivateThread, ChannelType.AnnouncementThread];

export default defineCommand({
	name: "server-info",
	description: "Displays information about this server.",
	category: "info",
	private: true,
	aliases: ["server", "guildinfo"],
	guildOnly: true,

	async run(interaction) {
		const guild = inGuild(interaction);

		await interaction.deferReply();
		await guild.members.fetch().catch(() => null);

		const bots = guild.members.cache.filter((member) => member.user.bot).size;
		const humans = guild.memberCount - bots;

		const count = (types: ChannelType[]): number =>
			guild.channels.cache.filter((channel) => types.includes(channel.type)).size;

		const roles = guild.roles.cache.filter((role) => role.name !== "@everyone").sort((a, b) => b.position - a.position);

		const card = canAttachCard(interaction)
			? await renderIdentity({
					kind: "server",
					design: await getCardDesign(guild.id),
					displayName: guild.name,
					avatarUrl: guild.iconURL({ extension: "png", size: 256 }) ?? "",
					caption: formatNumber(guild.memberCount) + " عضو",
					detail: formatNumber(guild.channels.cache.size) + " قناة  ·  " + formatNumber(roles.size) + " رتبة",
				})
			: null;
		const builder = embed({
			category: "info",
			title: guild.name,
			description: guild.description ?? "لا يوجد وصف للسيرفر.",
			fields: [
				{
					name: "عام",
					value: [
						`📜 **تاريخ الإنشاء** ${discordTime(guild.createdAt, "R")}`,
						`💳 **ID** ${guild.id}`,
						`👑 **المالك** <@${guild.ownerId}>`,
						`🌍 **اللغة** ${localeName(guild.preferredLocale)}`,
						`💻 **رابط الدعوة الخاص** ${guild.vanityURLCode ?? "لا يوجد"}`,
					].join("\n"),
				},
				{
					name: "الحماية",
					value: [
						`👀 **فلتر المحتوى** ${titleCase(GuildExplicitContentFilter[guild.explicitContentFilter])}`,
						`🔞 **مستوى NSFW** ${titleCase(GuildNSFWLevel[guild.nsfwLevel])}`,
						`🔒 **التحقق** ${titleCase(GuildVerificationLevel[guild.verificationLevel])}`,
					].join("\n"),
					inline: true,
				},
				{
					name: `الأعضاء (${formatNumber(guild.memberCount)})`,
					value: [`👥 **الأعضاء** ${formatNumber(humans)}`, `🤖 **البوتات** ${formatNumber(bots)}`].join("\n"),
					inline: true,
				},
				{
					name: "التعزيزات",
					value: [
						`📈 **المستوى** ${guild.premiumTier}`,
						`💎 **التعزيزات** ${guild.premiumSubscriptionCount ?? 0}`,
					].join("\n"),
					inline: true,
				},
				{
					name: `القنوات (${guild.channels.cache.size})`,
					value: [
						`💬 **كتابية** ${count(TEXT_TYPES)}`,
						`🔊 **صوتية** ${count(VOICE_TYPES)}`,
						`🧵 **محادثات فرعية** ${count(THREAD_TYPES)}`,
						`📑 **أقسام** ${count([ChannelType.GuildCategory])}`,
					].join("\n"),
					inline: true,
				},
				{
					name: `الرموز والملصقات (${guild.emojis.cache.size + guild.stickers.cache.size})`,
					value: [
						`📺 **متحركة** ${guild.emojis.cache.filter((emoji) => emoji.animated).size}`,
						`🗿 **ثابتة** ${guild.emojis.cache.filter((emoji) => !emoji.animated).size}`,
						`🏷 **ملصقات** ${guild.stickers.cache.size}`,
					].join("\n"),
					inline: true,
				},
				{
					name: "المزايا",
					value: truncate(guild.features.map((feature) => `- ${titleCase(feature)}`).join("\n") || "لا يوجد", 1_000),
					inline: true,
				},
				{
					name: `الرتب (${roles.size})`,
					value: truncate(roles.map((role) => role.toString()).join(" ") || "لا يوجد", 1_000),
				},
			],
			footer: `${guild.name} • ${guild.id}`,
			...(guild.iconURL() !== null ? { thumbnail: guild.iconURL({ size: 1024 })! } : {}),
			...(card ? { image: "attachment://server.png" } : {}),
			...(guild.bannerURL() !== null ? { url: guild.bannerURL({ size: 1024 })! } : {}),
		});

		await reply(interaction, { embeds: [builder], files: card ? [card] : [] });
	},
});

function localeName(locale: string): string {
	try {
		return new Intl.DisplayNames(["ar"], { type: "language" }).of(locale) ?? locale;
	} catch {
		return locale;
	}
}
