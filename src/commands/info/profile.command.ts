import { strings } from "@config/strings";
import { defineCommand } from "@core/command";
import { UserFacingError } from "@core/errors";
import { getCardDesign } from "@database/repositories/commandToggleRepository";
import { deleteProfile, getProfile } from "@database/repositories/profileRepository";
import { canAttachCard, renderIdentity } from "@lib/canvas";
import { embed, reply, successEmbed } from "@lib/discord";
import { discordTime } from "@lib/format";
import { type ProfileProblem, profileProblem, saveOwnProfile } from "@lib/info";
import { PROFILE_LIMITS, profileBody } from "@testify/shared";

const PROBLEM_TEXT: Record<ProfileProblem, string> = {
	profanity: strings.generic.profanity,
	birthday: "اكتب عيد ميلادك كالتاريخ الحقيقي `YYYY-MM-DD`، ليس في وقت لاحق من اليوم.",
};

export default defineCommand({
	name: "profile",
	description: "Views and edits your public profile.",
	category: "info",
	private: true,
	subcommands: [
		{
			name: "view",
			description: "Look at a profile.",
			options: [{ name: "user", description: "Whose profile. Defaults to you.", type: "user" }],
			async run(interaction) {
				const target = interaction.options.getUser("user") ?? interaction.user;
				await interaction.deferReply();
				const profile = await getProfile(target.id);
				if (!profile) throw new UserFacingError(`${target.username} لم ينشئ ملفاً شخصياً بعد.`);

				const card = canAttachCard(interaction)
					? await renderIdentity({
							kind: "profile",
							design: await getCardDesign(interaction.guildId),
							displayName: target.displayName,
							avatarUrl: target.displayAvatarURL({ extension: "png", size: 256 }),
							caption: profile.about.replace(/\s+/gu, " "),
							detail: profile.favouriteSong.replace(/\s+/gu, " "),
						})
					: null;
				await reply(interaction, {
					files: card ? [card] : [],
					embeds: [
						embed({
							category: "info",
							title: `ملف ${target.displayName}`,
							description: profile.about,
							fields: [
								{ name: "الأغنية المفضلة", value: profile.favouriteSong, inline: true },
								{ name: "اللعبة المفضلة", value: profile.favouriteGame ?? "غير محدد", inline: true },
								{ name: "الهوايات", value: profile.hobbies ?? "غير محدد", inline: true },
								{
									name: "عيد الميلاد",
									value: profile.birthday !== null ? discordTime(profile.birthday, "D") : "غير محدد",
									inline: true,
								},
								{ name: "إنشاء الملف", value: discordTime(profile.createdAt, "R"), inline: true },
							],
							...(card ? { image: "attachment://profile.png" } : {}),
						}),
					],
				});
			},
		},
		{
			name: "set",
			description: "Create or update your profile.",
			options: [
				{
					name: "about",
					description: "A short bio.",
					type: "string",
					required: true,
					maxLength: PROFILE_LIMITS.about,
				},
				{
					name: "favourite-song",
					description: "Your favourite song.",
					type: "string",
					required: true,
					maxLength: PROFILE_LIMITS.favouriteSong,
				},
				{
					name: "favourite-game",
					description: "Your favourite game.",
					type: "string",
					maxLength: PROFILE_LIMITS.favouriteGame,
				},
				{ name: "hobbies", description: "What you do for fun.", type: "string", maxLength: PROFILE_LIMITS.hobbies },
				{ name: "birthday", description: "Your birthday, as YYYY-MM-DD.", type: "string" },
			],
			async run(interaction) {
				const parsed = profileBody.safeParse({
					about: interaction.options.getString("about", true),
					favouriteSong: interaction.options.getString("favourite-song", true),
					favouriteGame: interaction.options.getString("favourite-game"),
					hobbies: interaction.options.getString("hobbies"),
					birthday: interaction.options.getString("birthday"),
				});
				if (!parsed.success) throw new UserFacingError("اكتب سيرة الذكري و أغنية مفضلة كل واحد ضمن حدوده.");

				const problem = profileProblem(parsed.data);
				if (problem !== null) throw new UserFacingError(PROBLEM_TEXT[problem]);

				await saveOwnProfile(interaction.user.id, parsed.data);

				await reply(interaction, {
					embeds: [successEmbed("تم حفظ ملفك الشخصي.")],
				});
			},
		},
		{
			name: "delete",
			description: "Delete your profile.",
			async run(interaction) {
				const removed = await deleteProfile(interaction.user.id);
				if (!removed) throw new UserFacingError("ليس لديك ملف تعريف لتحذيفه.");

				await reply(interaction, {
					embeds: [successEmbed("تم حذف ملفك الشخصي.")],
				});
			},
		},
	],
});
