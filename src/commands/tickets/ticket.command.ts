import { ChannelType, PermissionFlagsBits } from "discord.js";
import { channelOption, defineCommand, inGuild, roleOption, textChannelOption } from "@core/command";
import { UserFacingError } from "@core/errors";
import { readerLanguage } from "@core/language";
import { deleteTicketSetup, getTicketSetup, saveTicketSetup } from "@database/repositories/ticketRepository";
import { embed, reply, requirePostable, successEmbed } from "@lib/discord";
import { normaliseTicketSetup, publishTicketPanel, staffRoleProblem } from "@lib/tickets";

export default defineCommand({
	name: "ticket",
	description: "Sets up the ticket panel members use to contact your staff.",
	category: "tickets",
	private: true,
	guildOnly: true,
	permissions: [PermissionFlagsBits.ManageGuild],
	botPermissions: [PermissionFlagsBits.ManageChannels, PermissionFlagsBits.ManageRoles],

	subcommands: [
		{
			name: "setup",
			description: "Posts the ticket panel and saves where tickets should go.",
			options: [
				{ name: "panel-channel", description: "Where the panel is posted.", type: "channel", required: true },
				{ name: "category", description: "The category new tickets are created in.", type: "channel", required: true },
				{
					name: "transcripts",
					description: "Where closed-ticket transcripts are sent.",
					type: "channel",
					required: true,
				},
				{ name: "staff-role", description: "The role that can see and handle tickets.", type: "role", required: true },
				{ name: "message", description: "The text shown on the panel.", type: "string", maxLength: 1_000 },
				{ name: "button-label", description: "The text on the button.", type: "string", maxLength: 40 },
			],

			async run(interaction) {
				const guild = inGuild(interaction);

				const staffRole = roleOption(interaction, "staff-role", true);
				if (!staffRole) throw new UserFacingError("اختر رتبة فريق الدعم.");
				if (staffRole.id !== (await getTicketSetup(guild.id))?.handlerRoleId) {
					const mentionsEveryRole = interaction.memberPermissions?.has(PermissionFlagsBits.MentionEveryone) === true;
					const problem = staffRoleProblem(guild, staffRole.id, mentionsEveryRole);
					if (problem !== null) throw new UserFacingError(problem);
				}

				const panelChannel = textChannelOption(interaction, "panel-channel");
				if (!panelChannel) throw new UserFacingError("اختر قناة يمكنني نشر اللوحة فيها.");
				const language = readerLanguage(interaction);
				requirePostable(panelChannel, language, [PermissionFlagsBits.EmbedLinks]);

				const category = channelOption(interaction, "category");
				if (category?.type !== ChannelType.GuildCategory) {
					throw new UserFacingError("اختر فئة قنوات صالحة.");
				}

				const transcripts = textChannelOption(interaction, "transcripts");
				if (!transcripts) throw new UserFacingError("اختر قناة أستطيع إرسال نسخ المحادثات إليها.");
				requirePostable(transcripts, language, [PermissionFlagsBits.EmbedLinks, PermissionFlagsBits.AttachFiles]);

				const description =
					interaction.options.getString("message") ?? "Press the button below and we will be with you shortly.";
				const buttonLabel = interaction.options.getString("button-label") ?? "Create ticket";

				const messageId = await publishTicketPanel(guild, {
					...normaliseTicketSetup(null),
					panelChannelId: panelChannel.id,
					description,
					buttonLabel,
				});

				await saveTicketSetup(guild.id, {
					channelId: panelChannel.id,
					categoryId: category.id,
					transcriptChannelId: transcripts.id,
					handlerRoleId: staffRole.id,
					everyoneRoleId: guild.roles.everyone.id,
					description,
					buttonLabel,
					buttonEmoji: "🎫",
					messageId,
				});

				await reply(interaction, {
					embeds: [successEmbed(`تم نشر لوحة التذاكر في ${panelChannel}.`)],
				});
			},
		},
		{
			name: "status",
			description: "Shows how tickets are currently configured.",
			async run(interaction) {
				const guild = inGuild(interaction);
				const setup = await getTicketSetup(guild.id);

				if (!setup) throw new UserFacingError("ابدأ بإعداد التذاكر عبر `/ticket setup`.");

				await reply(interaction, {
					embeds: [
						embed({
							category: "tickets",
							title: "إعدادات التذاكر",
							fields: [
								{ name: "اللوحة", value: `<#${setup.channelId}>`, inline: true },
								{ name: "الفئة", value: `<#${setup.categoryId}>`, inline: true },
								{ name: "سجل المحادثات", value: `<#${setup.transcriptChannelId}>`, inline: true },
								{ name: "رتبة الدعم", value: `<@&${setup.handlerRoleId}>`, inline: true },
							],
						}),
					],
				});
			},
		},
		{
			name: "disable",
			description: "Turns the ticket system off. Existing ticket channels are left alone.",
			async run(interaction) {
				const guild = inGuild(interaction);

				if (!(await deleteTicketSetup(guild.id))) {
					throw new UserFacingError("لا يوجد نظام تذاكر مُعدّ في هذا السيرفر.");
				}

				await reply(interaction, {
					embeds: [successEmbed("أوقفنا استقبال التذاكر. يمكنك حذف رسالة اللوحة يدوياً.")],
				});
			},
		},
	],
});
