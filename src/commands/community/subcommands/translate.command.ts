import { z } from "zod";
import { defineCommand } from "@core/command";
import { UserFacingError } from "@core/errors";
import { embed, reply } from "@lib/discord";
import { truncate } from "@lib/format";
import { fetchJson } from "@lib/infra";

const responseSchema = z.tuple([z.array(z.array(z.string().nullable())), z.unknown(), z.string()]).rest(z.unknown());

const LANGUAGES = [
	{ name: "الإنجليزية", value: "en" },
	{ name: "الإسبانية", value: "es" },
	{ name: "الفرنسية", value: "fr" },
	{ name: "الألمانية", value: "de" },
	{ name: "الإيطالية", value: "it" },
	{ name: "البرتغالية", value: "pt" },
	{ name: "الهولندية", value: "nl" },
	{ name: "البولندية", value: "pl" },
	{ name: "الروسية", value: "ru" },
	{ name: "اليابانية", value: "ja" },
	{ name: "الكورية", value: "ko" },
	{ name: "الصينية", value: "zh-CN" },
	{ name: "العربية", value: "ar" },
	{ name: "الهندية", value: "hi" },
	{ name: "التركية", value: "tr" },
];

export default defineCommand({
	name: "translate",
	description: "Translates text into another language.",
	category: "community",
	cooldown: 5_000,
	options: [
		{ name: "to", description: "The target language.", type: "string", required: true, choices: LANGUAGES },
		{
			name: "text",
			description: "The text to translate.",
			type: "string",
			required: true,
			maxLength: 900,
		},
	],

	async run(interaction) {
		await interaction.deferReply();

		const target = interaction.options.getString("to", true);
		const text = interaction.options.getString("text", true);

		const payload = await fetchJson(
			"google-translate",
			"https://translate.googleapis.com/translate_a/single",
			responseSchema,
			{
				query: { client: "gtx", sl: "auto", tl: target, dt: "t", q: text },
			},
		);

		const translated = payload[0]
			.map((segment) => segment[0] ?? "")
			.join("")
			.trim();

		if (translated.length === 0) throw new UserFacingError("لم أستطع ترجمة ذلك.");

		await reply(interaction, {
			embeds: [
				embed({
					category: "community",
					title: "الترجمة",
					fields: [
						{ name: `Original (${payload[2]})`, value: truncate(text, 1_000) },
						{ name: `Translated (${target})`, value: truncate(translated, 1_000) },
					],
				}),
			],
		});
	},
});
