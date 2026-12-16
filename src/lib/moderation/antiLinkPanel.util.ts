import { customId } from "@core/button";
import { option, select, selectRow } from "@lib/discord/components.util";
import { type ContainerMessage } from "@lib/discord/discord.types";
import { humanisePermission } from "@lib/format/format.util";
import { ANTILINK_PANEL_ID } from "@lib/moderation/moderation.constants";
import { type AntiLinkPanelState } from "@lib/moderation/moderation.types";
import { settingsScreen, switchAction } from "@lib/settings/settingsScreen.util";
import { BYPASS_PERMISSIONS, type BypassPermission, DEFAULT_BYPASS, isBypassPermission } from "@testify/shared";

/** Link removal, configured from one screen rather than `enable`/`disable`/`status`. */

/** The permissions worth offering as a bypass live in `@testify/shared`, so the web form offers the same four. */
export { BYPASS_PERMISSIONS, type BypassPermission, DEFAULT_BYPASS, isBypassPermission };

export function antiLinkPanel(state: AntiLinkPanelState, ownerId: string): ContainerMessage {
	return settingsScreen({
		id: ANTILINK_PANEL_ID,
		ownerId,
		category: "settings",
		title: "⁇  إزالة الروابط",
		status: state.enabled
			? `الروابط التي نشرتها الأعضاء بدون **${humanisePermission(state.bypass)}** يتم حذفها، ويتم تحذير العضو.`
			: "يمكن لأعضاء المشاركة تحريراً، قم بتشغيله أدناه.",
		...(state.note !== undefined ? { note: state.note } : {}),
		pickers: [
			{
				label: "إذن التجاوز",
				hint: "الأعضاء الذين يحملون هذا يمكن أن ينشروا روابط.",
				control: selectRow(
					select({
						id: customId(ANTILINK_PANEL_ID, "bypass", ownerId),
						placeholder: "من قد يضع الروابط..",
						disabled: !state.enabled,
						options: BYPASS_PERMISSIONS.map((permission) =>
							option({
								label: humanisePermission(permission),
								value: permission,
								description: `الأعضاء ${humanisePermission(permission)} غير مُصفاة`,
								selected: permission === state.bypass,
							}),
						),
					}),
				),
			},
		],
		actions: [switchAction(state.enabled)],
		footer: "كل إزالة تسجل كتحذير، لذلك المرتكبون المتكررين مرئيين في `/warn list`.",
	});
}
