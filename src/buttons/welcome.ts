import { MessageFlags, PermissionFlagsBits } from "discord.js";
import { defineButton } from "@core/button";
import { UserFacingError } from "@core/errors";
import { disableWelcome, getWelcome, saveWelcome } from "@database/repositories/welcomeRepository";
import { modalForm, pickedChannelId, redrawPanel } from "@lib/discord";
import { recordsSettings } from "@lib/settings";
import {
	DEFAULT_WELCOME_MESSAGE,
	greetingFor,
	isWelcomeStyle,
	normaliseWelcome,
	WELCOME_LIMITS,
	WELCOME_PANEL_ID,
	type WelcomeConfig,
	welcomePanel,
} from "@lib/welcome";

async function currentConfig(guildId: string): Promise<WelcomeConfig | null> {
	return normaliseWelcome(await getWelcome(guildId));
}

export default recordsSettings(
	["welcome.update"],
	defineButton({
		id: WELCOME_PANEL_ID,
		ownerOnly: true,

		async run(interaction, context) {
			if (interaction.guild === null) return;

			if (interaction.memberPermissions?.has(PermissionFlagsBits.ManageGuild) !== true) {
				throw new UserFacingError("تحتاج إلى إذن إدارة السيرفر لتغيير رسائل الترحيب.");
			}

			const guild = interaction.guild;
			const ownerId = interaction.user.id;
			const config = await currentConfig(guild.id);

			const show = async (next: WelcomeConfig | null, note?: string): Promise<void> => {
				await redrawPanel(
					interaction,
					welcomePanel({ config: next, ...(note !== undefined ? { note } : {}) }, ownerId),
				);
			};

			switch (context.action) {
				case "channel": {
					const channelId = await pickedChannelId(interaction, guild);
					if (channelId === null) return;

					const saved = await saveWelcome(guild.id, {
						channelId,
						...(config === null ? { message: DEFAULT_WELCOME_MESSAGE, style: "card" as const } : {}),
					});

					await show(normaliseWelcome(saved), config === null ? "إعداد الضغط على المشاهدة." : undefined);
					return;
				}

				case "style": {
					if (config === null) return;

					const [style] = context.args;
					if (style === undefined || !isWelcomeStyle(style)) return;

					await saveWelcome(guild.id, { style });
					await show({ ...config, style });
					return;
				}

				case "edit": {
					if (!interaction.isMessageComponent()) return;
					if (config === null) throw new UserFacingError("اختر قناة أولاً");

					await interaction.showModal(
						modalForm({
							id: WELCOME_PANEL_ID,
							action: "save-message",
							args: [ownerId],
							title: "رسالة الترحيب",
							fields: [
								{
									id: "message",
									label: "استخدم {user} و{server} و{count}",
									paragraph: true,
									value: config.message,
									maxLength: WELCOME_LIMITS.maxMessage,
								},
							],
						}),
					);
					return;
				}

				case "save-message": {
					if (!interaction.isModalSubmit()) return;
					if (config === null) return;

					const message = interaction.fields.getTextInputValue("message").trim();
					if (message.length === 0) throw new UserFacingError("لا يمكن أن تكون التحية فارغة.");

					await saveWelcome(guild.id, { message });
					await show({ ...config, message }, "رسالة تحديث.");
					return;
				}

				case "preview": {
					if (config === null) return;
					if (interaction.member === null) return;

					const member = await guild.members.fetch(ownerId).catch(() => null);
					if (member === null) throw new UserFacingError("لم أستطع قراءة ملف تعريف أعضائك لإنشاء عرض مسبق.");

					const greeting = await greetingFor(member, config, await getWelcome(guild.id));
					await interaction.reply({ ...greeting, flags: MessageFlags.Ephemeral });
					return;
				}

				case "clear-bg": {
					if (config === null) return;

					await saveWelcome(guild.id, { background: null });
					await show({ ...config, hasBackground: false }, "تم إزالة الخلفية، البطاقة تستخدم التشغيل الافتراضي مرة أخرى.");
					return;
				}

				case "off": {
					await disableWelcome(guild.id);
					await show(null, "لن يتم الترحيب بأي أحد من الآن فصاعداً.");
					return;
				}

				default:
					return;
			}
		},
	}),
);
