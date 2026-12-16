import { PermissionFlagsBits } from "discord.js";
import { defineButton } from "@core/button";
import { UserFacingError } from "@core/errors";
import { disableAntiLink, getAntiLink, setAntiLink } from "@database/repositories/antiLinkRepository";
import { humanisePermission } from "@lib/format";
import {
	ANTILINK_PANEL_ID,
	antiLinkPanel,
	type AntiLinkPanelState,
	DEFAULT_BYPASS,
	isBypassPermission,
} from "@lib/moderation";
import { recordsSettings } from "@lib/settings";

export async function antiLinkState(guildId: string): Promise<AntiLinkPanelState> {
	const settings = await getAntiLink(guildId);
	const stored = settings?.bypassPermission ?? "";

	return {
		enabled: settings !== null,
		// A stored permission may be anything, and an unknown one would let nobody bypass.
		bypass: isBypassPermission(stored) ? stored : DEFAULT_BYPASS,
	};
}

export default recordsSettings(
	["settings.anti-link"],
	defineButton({
		id: ANTILINK_PANEL_ID,
		ownerOnly: true,

		async run(interaction, context) {
			if (interaction.guild === null) return;
			if (!interaction.isMessageComponent()) return;

			if (interaction.memberPermissions?.has(PermissionFlagsBits.ManageGuild) !== true) {
				throw new UserFacingError("تحتاج إلى إدارة السيرفر الإذن لتغيير إزالة الرابط.");
			}

			const guildId = interaction.guild.id;
			const ownerId = interaction.user.id;
			const state = await antiLinkState(guildId);

			const show = async (next: AntiLinkPanelState, note?: string): Promise<void> => {
				await interaction.update(antiLinkPanel({ ...next, ...(note !== undefined ? { note } : {}) }, ownerId));
			};

			switch (context.action) {
				case "toggle": {
					if (state.enabled) {
						await disableAntiLink(guildId);
						await show({ ...state, enabled: false }, "المرافق مسموحة مرة أخرى.");
						return;
					}

					await setAntiLink(guildId, state.bypass);
					await show({ ...state, enabled: true }, "ستزيل الروابط من الآن فصاعداً.");
					return;
				}

				case "bypass": {
					if (!interaction.isStringSelectMenu()) return;
					if (!state.enabled) return;

					const [chosen] = interaction.values;
					if (chosen === undefined || !isBypassPermission(chosen)) return;

					await setAntiLink(guildId, chosen);
					await show({ ...state, bypass: chosen }, `${humanisePermission(chosen)} قد لا تزال ترسل روابط.`);
					return;
				}

				default:
					return;
			}
		},
	}),
);
