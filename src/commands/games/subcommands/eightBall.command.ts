import { randomInt } from "node:crypto";
import { defineCommand } from "@core/command";
import { embed, reply } from "@lib/discord";
import { truncate } from "@lib/format";

const ANSWERS = [
	"هذا مؤكد.",
	"بلا شك.",
	"يمكنك الاعتماد عليه.",
	"على الأرجح.",
	"الإشارات تشير إلى نعم.",
	"اسأل ثانية لاحقاً.",
	"من الأفضل ألا أخبرك الآن.",
	"لا أستطيع التنبؤ الآن.",
	"لا تعتمد عليه.",
	"إجابتي هي لا.",
	"-شكوك كبير.",
	"بالتأكيد لا.",
] as const;

export default defineCommand({
	name: "8ball",
	description: "Asks the magic eight ball.",
	category: "games",
	options: [{ name: "question", description: "What you want to know.", type: "string", required: true }],

	async run(interaction) {
		await reply(interaction, {
			embeds: [
				embed({
					category: "games",
					title: "كرة ثمانية سحرية",
					fields: [
						{ name: "السؤال", value: truncate(interaction.options.getString("question", true), 500) },
						{ name: "الإجابة", value: ANSWERS[randomInt(ANSWERS.length)] ?? ANSWERS[0] },
					],
				}),
			],
		});
	},
});
