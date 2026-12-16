import { SECOND_MS } from "@config/constants";
import { defineCommand } from "@core/command";
import { type AnalyticsChoice, analyticsChoice, chooseAnalytics, eraseAnalytics, siteUrl } from "@lib/bot";
import { embed, reply, successEmbed } from "@lib/discord";

const SENT: Record<AnalyticsChoice["sending"], string> = {
	off: "البوت لا يرسل تحليلات الاستخدام إلى أي مكان الآن إذا بدأ، فإنه سوف يواصل إلى الخيار أدناه.",
	identified:
		"عندما تستخدم أمرًا أو زرًا أو قائمة أو نموذجًا، يرسل البوت أي واحد، متى، في أي سيرفر وما إذا كان يعمل إلى خدمة تحليلات تشغلها أصحابها. يتم توفير هوية مستخدم Discord الخاصة بك، واسم المستخدم والصورة مع ذلك، وتحتفظ بالتشفير لمدة 90 يوماً على الأكثر، حتى يتمكن أصحابها من النظر في المشاكل والاستغلال.",
	hashed:
		"عندما تستخدم أمرًا أو زرًا أو قائمة أو نموذجًا، يرسل البوت أي واحد، متى، في أي سيرفر وما إذا كان يعمل إلى خدمة تحليلات تشغلها أصحابها. بدلاً من معرف المستخدم الخاص بك يرسل رمزًا يتغير بانتظام ولا يمكن تعقبه إليك.",
};

export function privacyEmbed(choice: AnalyticsChoice, policyUrl: string | null) {
	const lines = [
		SENT[choice.sending],
		"لا يرسل رسائلك أو أي شيء تكتب في أمر.",
		"",
		choice.optedOut
			? "**أنتِ خارجة**، لذا لا شيء تفعله يتم إرساله. `/privacy opt-in` يُشغّلُه مرة أخرى."
			: "اختر أي وقت مع `/privacy opt-out`. `/privacy erase` أيضاً يُحذف ما تم إرساله بالفعل.",
		"",
		"هذا يغطي تحليل الاستخدام فقط. ما يحتفظ عليه السيرفرات من خلال ميزات البوت، مثل المستويات أو التحذيرات، يتم تغطيته من قبل `/delete-my-data`.",
	];
	if (policyUrl !== null) lines.push("", `إشعار الخصوصية: ${policyUrl}`);
	return embed({ category: "info", title: "تحليل الاستخدام", description: lines.join("\n") });
}

const ERASED = {
	erased:
		"تم حذف ما كان يحمل تحليل الاستخدام عنك، وأنت خارج عن ذلك من الآن فصاعداً أي شيء لم يعد بإمكانهم ربطك به ينتهي بنفسه.",
	failed:
		"أنت غير متفق من الآن فصاعداً، لكن خدمة التحليلات لم تتمكن من الوصول إليها لإزالة ما تمتلكه بالفعل `/privacy erase` مرة أخرى لاحقاً.",
	off: "أنت خارجة، البوت لا يرسل تحليلات الاستخدام إلى أي مكان الآن، لذا لم يكن هناك شيء لتحذيته.",
} as const;

export default defineCommand({
	name: "privacy",
	description: "Shows what the bot's usage analytics record about you, and lets you opt out.",
	category: "info",
	private: true,
	cooldown: 5 * SECOND_MS,
	subcommands: [
		{
			name: "info",
			description: "Shows what the usage analytics record about you, and whether you're opted out.",
			async run(interaction, client) {
				const site = siteUrl(client.env);
				const policy = site === null ? null : `${site.replace(/\/$/, "")}/privacy`;
				await reply(interaction, {
					embeds: [privacyEmbed(await analyticsChoice(client, interaction.user.id), policy)],
				});
			},
		},
		{
			name: "opt-out",
			description: "Stops sending anything you do with the bot to its usage analytics.",
			async run(interaction, client) {
				await chooseAnalytics(client, interaction.user.id, true);
				await reply(interaction, {
					embeds: [
						successEmbed(
							"انتهى، لا شيء تفعله مع البوت يتم إرساله إلى تحليلات الاستخدام. `/privacy opt-in` يُشغّلُه مرة أخرى.",
						),
					],
				});
			},
		},
		{
			name: "opt-in",
			description: "Counts your use of the bot in its usage analytics again.",
			async run(interaction, client) {
				await chooseAnalytics(client, interaction.user.id, false);
				await reply(interaction, {
					embeds: [successEmbed("شكراً، إن استخدامك للبوت يحتسب في تحليلات الاستخدام مرة أخرى.")],
				});
			},
		},
		{
			name: "erase",
			description: "Deletes what the usage analytics hold about you, and opts you out.",
			async run(interaction, client) {
				await interaction.deferReply();
				const outcome = await eraseAnalytics(client, interaction.user.id);
				await reply(interaction, { embeds: [successEmbed(ERASED[outcome])] });
			},
		},
	],
});
