import { createHash } from "node:crypto";
import { defineCommand } from "@core/command";
import { UserFacingError } from "@core/errors";
import { embed, reply } from "@lib/discord";
import { progressBar } from "@lib/format";

function compatibility(firstId: string, secondId: string): number {
	const key = [firstId, secondId].sort().join(":");
	const digest = createHash("sha256").update(key).digest();
	return digest.readUInt8(0) % 101;
}

function verdict(score: number): string {
	if (score >= 90) return "A perfect match. 💞";
	if (score >= 70) return "هناك إمكانات حقيقية هنا";
	if (score >= 50) return "يمكن أن تعمل مع بعض الجهد";
	if (score >= 30) return "سيكون الأمر معقداً";
	return "أفضل ترك كأصدقاء";
}

export default defineCommand({
	name: "relationship",
	description: "Checks the compatibility between two people.",
	category: "fun",
	guildOnly: true,
	cooldown: 5_000,
	options: [
		{ name: "first", description: "The first person.", type: "user", required: true },
		{ name: "second", description: "The second person. Defaults to you.", type: "user" },
	],

	async run(interaction) {
		const first = interaction.options.getUser("first", true);
		const second = interaction.options.getUser("second") ?? interaction.user;

		if (first.id === second.id) throw new UserFacingError("اختر شخصين مختلفين.");

		const score = compatibility(first.id, second.id);

		await reply(interaction, {
			embeds: [
				embed({
					category: "fun",
					title: "⁇  التحقق من الموافقة",
					description: [
						`**${first.displayName}** 💞 **${second.displayName}**`,
						"",
						`${progressBar(score, 100)} **${score}%**`,
						"",
						verdict(score),
					].join("\n"),
					thumbnail: first.displayAvatarURL(),
				}),
			],
		});
	},
});
