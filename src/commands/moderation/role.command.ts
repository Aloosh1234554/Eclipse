import { PermissionFlagsBits } from "discord.js";
import { strings } from "@config/strings";
import { asMember, defineCommand, inGuild, roleOption, type CommandInput } from "@core/command";
import { UserFacingError } from "@core/errors";
import { reply, successEmbed } from "@lib/discord";

export default defineCommand({
	name: "role",
	description: "Adds or removes a role from a member.",
	category: "moderation",
	private: true,
	guildOnly: true,
	permissions: [PermissionFlagsBits.ManageRoles],
	botPermissions: [PermissionFlagsBits.ManageRoles],
	subcommands: [
		{
			name: "add",
			description: "Gives a role to a member.",
			options: [
				{ name: "user", description: "Who to give the role to.", type: "user", required: true },
				{ name: "role", description: "The role to add.", type: "role", required: true },
			],
			run: (interaction) => apply(interaction, "add"),
		},
		{
			name: "remove",
			description: "Takes a role away from a member.",
			options: [
				{ name: "user", description: "Who to take the role from.", type: "user", required: true },
				{ name: "role", description: "The role to remove.", type: "role", required: true },
			],
			run: (interaction) => apply(interaction, "remove"),
		},
	],
});

async function apply(interaction: CommandInput, mode: "add" | "remove"): Promise<void> {
	const guild = inGuild(interaction);
	const moderator = asMember(interaction);
	const target = interaction.options.getUser("user", true);
	const role = roleOption(interaction, "role");

	if (!role) throw new UserFacingError("لم أستطع العثور على هذا الدور.");
	if (role.managed) throw new UserFacingError("هذه الدورية تديرها التكامل ولا يمكن تعيينها.");

	if (moderator.id !== guild.ownerId && role.position >= moderator.roles.highest.position) {
		throw new UserFacingError("هذه الدورة هي مساوية أو أعلى من الخاص بك.");
	}

	const me = guild.members.me;
	if (me && role.position >= me.roles.highest.position) {
		throw new UserFacingError("هذا الرتبة أعلى من دوري، لذا لا أستطيع تعيينها.");
	}

	const member = await guild.members.fetch(target.id).catch(() => null);
	if (!member) throw new UserFacingError(strings.moderation.memberNotFound);

	const hasRole = member.roles.cache.has(role.id);
	if (mode === "add" && hasRole) throw new UserFacingError(`${target} لقد ${role}.`);
	if (mode === "remove" && !hasRole) throw new UserFacingError(`${target} لا يوجد ${role}.`);

	if (mode === "add") await member.roles.add(role, `إضافة ${interaction.user.username}`);
	else await member.roles.remove(role, `تم إزالةها ${interaction.user.username}`);

	await reply(interaction, {
		embeds: [successEmbed(mode === "add" ? `إضافة ${role} إلى ${target}.` : `إزالة ${role} من ${target}.`)],
	});
}
