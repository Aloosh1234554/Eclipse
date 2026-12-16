import { defineCommand, roleOption } from "@core/command";
import { UserFacingError } from "@core/errors";
import { embed, reply } from "@lib/discord";
import { discordTime, formatNumber, humanisePermission, truncate } from "@lib/format";

export default defineCommand({
	name: "role-info",
	description: "Shows information about a role.",
	category: "info",
	private: true,
	guildOnly: true,
	options: [{ name: "role", description: "The role to look up.", type: "role", required: true }],

	async run(interaction) {
		const role = roleOption(interaction, "role");
		if (!role) throw new UserFacingError("لم أجد هذا الرتبة في هذا السيرفر.");
		if (role.name === "@everyone") throw new UserFacingError("المجلس `@everyone` لا يوجد معلومات مفيدة.");

		const permissions = role.permissions.toArray();

		await reply(interaction, {
			embeds: [
				embed({
					colour: role.colors.primaryColor === 0 ? undefined : role.hexColor,
					category: "info",
					title: `الدور: ${role.name}`,
					fields: [
						{ name: "اللون", value: role.hexColor, inline: true },
						{ name: "الترتيب", value: String(role.position), inline: true },
						{ name: "الأعضاء", value: formatNumber(role.members.size), inline: true },
						{ name: "يمكن الإشارة إليها", value: role.mentionable ? "Yes" : "No", inline: true },
						{ name: "معروضة منفصلة", value: role.hoist ? "Yes" : "No", inline: true },
						{ name: "مدارة تلقائياً", value: role.managed ? "Yes" : "No", inline: true },
						{ name: "تاريخ الإنشاء", value: discordTime(role.createdAt, "R") },
						{
							name: `Permissions (${permissions.length})`,
							value: truncate(permissions.map(humanisePermission).join(", ") || "None", 1_000),
						},
					],
					footer: `هوية الدور: ${role.id}`,
				}),
			],
		});
	},
});
