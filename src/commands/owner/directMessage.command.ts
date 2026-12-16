import { botName } from "@core/brand";
import { defineCommand } from "@core/command";
import { UserFacingError } from "@core/errors";
import { embed, reply, successEmbed } from "@lib/discord";

export default defineCommand({
	name: "dm",
	description: "Sends a direct message through the bot.",
	category: "owner",
	private: true,
	ownerOnly: true,
	options: [
		{ name: "user", description: "Who to message.", type: "user", required: true },
		{ name: "message", description: "What to say.", type: "string", required: true, maxLength: 1_800 },
	],

	async run(interaction) {
		const target = interaction.options.getUser("user", true);
		const content = interaction.options.getString("message", true);

		try {
			await target.send({
				embeds: [
					embed({
						category: "owner",
						title: `رسالة من ${botName()}`,
						description: content,
						footer: `أرسلت من قبل ${interaction.user.username}`,
					}),
				],
			});
		} catch {
			throw new UserFacingError("لم أستطع إرسال رسالة مباشرة لهم، ربما تم إغلاق المكتب.");
		}

		await reply(interaction, {
			embeds: [successEmbed(`رسالة تم تسليمها إلى ${target}.`)],
		});
	},
});
