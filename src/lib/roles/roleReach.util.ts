import { type Guild, type GuildMember, PermissionFlagsBits, type Role } from "discord.js";
import { POWERFUL_PERMISSIONS } from "@lib/roles/roles.constants";

/** Who may have the bot hand out which role: the rule the dashboard, `/role-menu` and a member's own pick all share. */

/** Why the bot itself cannot give this role, whoever asks, or null when it can. */
function botGrantProblem(role: Role | undefined, guild: Guild): string | null {
	if (role === undefined) return "هذه الرتبة غير موجودة في السيرفر.";
	if (role.id === guild.id || role.managed) {
		return `${role.name} يتم إدارةها من قبل Discord أو التكامل، لذلك لا أحد يمكن أن يُوزعها.`;
	}

	const ceiling = guild.members.me?.roles.highest.position ?? 0;
	if (role.position >= ceiling)
		return `${role.name} يقع في أو فوق دور البوت نفسه الأعلى، لذلك لا يمكن أن يعطيه.`;

	return null;
}

/** Why the bot may not hand out this role on `member`'s behalf, or null when it may; no member means a bot owner. */
export function grantProblem(member: GuildMember | undefined, roleId: string, guild: Guild): string | null {
	const role = guild.roles.cache.get(roleId);
	const problem = botGrantProblem(role, guild);
	if (problem !== null || role === undefined) return problem;

	// Discord's own rule for Manage Roles: only below your highest role, unless you own the server.
	if (member !== undefined && member.id !== guild.ownerId && role.position >= member.roles.highest.position) {
		return `${role.name} يقع في أو فوق منصبك الأعلى، لذا لا يمكنك أن تسمح للبوت بتسليمها.`;
	}

	return null;
}

/**
 * Why `member` may not choose a role the bot then hands out by itself — on joining, on verifying, at a level — or null
 * when they may: Manage Roles, as Discord asks before anybody gives a role, then `rule`.
 */
export function chooserProblem(
	member: GuildMember,
	roleId: string,
	guild: Guild,
	rule: (member: GuildMember, roleId: string, guild: Guild) => string | null = grantProblem,
): string | null {
	if (!member.permissions.has(PermissionFlagsBits.ManageRoles)) {
		return "تحتاج إلى إدارة الرتب للحصول على الرتبة الذي يقدمه البوت.";
	}

	return rule(member, roleId, guild);
}

export function isPowerful(role: Role): boolean {
	return role.permissions.any([...POWERFUL_PERMISSIONS]);
}

/** Why a role cannot go on a menu members pick from: the grant rule, and nothing that moderates or administers. */
export function offerProblem(member: GuildMember | undefined, roleId: string, guild: Guild): string | null {
	const problem = grantProblem(member, roleId, guild);
	if (problem !== null) return problem;

	const role = guild.roles.cache.get(roleId);
	if (role !== undefined && isPowerful(role)) {
		return `${role.name} يحمل الإذنات المعتدلة أو الإدارية، لذلك لا يمكن لأعضاء اختيارها بأنفسهم.`;
	}

	return null;
}

/** Checked again on every pick, because a role's permissions or position can change after the menu was made. */
export function pickProblem(role: Role | undefined, guild: Guild): string | null {
	const problem = botGrantProblem(role, guild);
	if (problem !== null || role === undefined) return problem;

	return isPowerful(role) ? `${role.name} الآن يحمل الإذنات المعتدلة أو الإدارة.` : null;
}

/** Why the bot may not ping this role for somebody: Discord lets anybody ping a mentionable role, and the rest only to Mention Everyone. */
export function pingProblem(role: Role, mentionsEveryRole: boolean): string | null {
	if (role.mentionable || mentionsEveryRole) return null;
	return "لا يستطيع الأعضاء إرسال هذا الدور، لذا إذا كان البوت يستخدم إرسال هذا، فهو يحتاج إلى إذن ذكري الجميع.";
}
