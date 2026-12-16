import { randomInt } from "node:crypto";
import { defineCommand, inTextChannel } from "@core/command";
import { embed, reply } from "@lib/discord";

const SENTENCES = [
	"الثعلب البني السريع يقفز فوق الكلب اللذئ بالقرب من ضفة النهر",
	"كتابة النص بسرعة أسهل بكثير من كتابة النص بدقة تحت الضغط",
	"A well written command is worth a thousand lines of clever code",
	"كل حشرة تصحيحها اليوم هي تذكرة دعم لا تتلقى",
	"التماسك في قاعدة البرمجيات تفوق الروعة في أي ملف واحد",
	"قراءة الرمز بعناية هي أسرع طريقة لكتابته بشكل صحيح",
] as const;

/** Zero-width spaces stop a copy-paste from matching the prompt exactly. */
function obfuscate(sentence: string): string {
	return sentence.split("").join("\u200b");
}

export default defineCommand({
	name: "fast-type",
	description: "Race to type a sentence correctly.",
	category: "games",
	guildOnly: true,
	cooldown: 15_000,

	async run(interaction) {
		const channel = inTextChannel(interaction);
		const sentence = SENTENCES[randomInt(SENTENCES.length)] ?? SENTENCES[0];

		await reply(interaction, {
			embeds: [
				embed({
					category: "games",
					title: "النوع السريع",
					description: `Type this sentence exactly. You have 60 seconds.\n\n> ${obfuscate(sentence)}`,
				}),
			],
		});

		const startedAt = Date.now();
		const collected = await channel
			.awaitMessages({
				filter: (message) => message.content.trim().toLowerCase() === sentence.toLowerCase(),
				max: 1,
				time: 60_000,
			})
			.catch(() => null);

		const winner = collected?.first();

		if (!winner) {
			await interaction.followUp({
				embeds: [embed({ category: "games", title: "لقد انتهى الوقت", description: "Nobody managed it." })],
			});
			return;
		}

		const seconds = (Date.now() - startedAt) / 1_000;
		const wpm = Math.round((sentence.split(" ").length / seconds) * 60);

		await interaction.followUp({
			embeds: [
				embed({
					category: "games",
					title: "لدينا فوز",
					description: `${winner.author} finished in **${seconds.toFixed(2)}s** \u2014 about **${wpm} WPM**.`,
				}),
			],
		});
	},
});
