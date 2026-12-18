import { type APIEmbedField, type EmbedBuilder, type GuildMember, type User } from "discord.js";
import { getCardDesign } from "@database/repositories/commandToggleRepository";
import { renderIdentity } from "@lib/canvas/eclipseCard.util";
import { embed } from "@lib/discord/embeds.util";
import { discordTime } from "@lib/format/format.util";

/** Discord caps a field at 1,024 characters, which twenty role mentions stay well inside. */
const ROLES_SHOWN = 20;

export function avatarEmbed(user: User): EmbedBuilder {
	const url = user.displayAvatarURL({ size: 1024 });
	return embed({ category: "info", title: `صورة ${user.username}`, url, image: url });
}

export async function bannerEmbed(user: User): Promise<EmbedBuilder> {
	const fetched = await user.fetch(true);
	const url = fetched.bannerURL({ size: 1024 });

	if (url === null || url === undefined) {
		return embed({
			category: "info",
			title: `بانر ${user.username}`,
			description: "هذا المستخدم ليس لديه راية.",
		});
	}

	return embed({ category: "info", title: `بانر ${user.username}`, url, image: url });
}

/** The day, and how long ago under it, so a date reads at a glance and exactly. */
function when(at: Date): string {
	return `${discordTime(at, "D")}\n-# ${discordTime(at, "R")}`;
}

export function userInfoEmbed(user: User, member: GuildMember | null): EmbedBuilder {
	const fields: APIEmbedField[] = [
		{ name: "اسم المستخدم", value: user.username, inline: true },
		{ name: "ID", value: `\`${user.id}\``, inline: true },
		{ name: "بوت", value: user.bot ? "نعم" : "لا", inline: true },
		{ name: "تاريخ إنشاء الحساب", value: when(user.createdAt), inline: true },
	];

	if (member) {
		// The @everyone role shares the server's id, and every member holds it.
		const roles = member.roles.cache
			.filter((role) => role.id !== member.guild.id)
			.sort((a, b) => b.position - a.position)
			.map((role) => role.toString());
		const highest = member.roles.highest;

		fields.push(
			{ name: "تاريخ الانضمام", value: member.joinedAt ? when(member.joinedAt) : "غير معروف", inline: true },
			{ name: "الاسم المستعار", value: member.nickname ?? "لا يوجد", inline: true },
			{
				name: "أعلى رتبة",
				value: highest.id === member.guild.id ? "لا يوجد" : highest.toString(),
				inline: true,
			},
			{
				name: `الرتب (${String(roles.length)})`,
				value:
					roles.length === 0
						? "لا يوجد"
						: `${roles.slice(0, ROLES_SHOWN).join(" ")}${roles.length > ROLES_SHOWN ? ` و${String(roles.length - ROLES_SHOWN)} رتبة إضافية` : ""}`,
			},
			{
				name: "بداية التعزيز",
				value: member.premiumSince ? when(member.premiumSince) : "لا تعزيز",
				inline: true,
			},
		);
	}

	return embed({
		category: "info",
		title: user.displayName,
		fields,
		thumbnail: user.displayAvatarURL({ size: 512 }),
		footer: `معرّف المستخدم ${user.id}`,
	});
}

export async function memberCardMessage(
	user: User,
	member: GuildMember | null,
	guildId: string | null,
	withCard: boolean,
) {
	if (!withCard) return { embeds: [userInfoEmbed(user, member)], files: [] };
	const card = await renderIdentity({
		kind: "member",
		design: await getCardDesign(guildId),
		displayName: member?.displayName ?? user.displayName,
		avatarUrl: (member ?? user).displayAvatarURL({ extension: "png", size: 256 }),
		caption: "@" + user.username,
		detail: member ? "عدد الرتب " + String(Math.max(0, member.roles.cache.size - 1)) : "عضو ديسكورد",
	});
	return {
		embeds: [userInfoEmbed(user, member).setImage("attachment://member.png").setThumbnail(null)],
		files: [card],
	};
}
