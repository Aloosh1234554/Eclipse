import { ButtonStyle } from "discord.js";
import { customId } from "@core/button";
import { roleSelect, row } from "@lib/discord/components.util";
import { type ContainerMessage } from "@lib/discord/discord.types";
import { AUTOROLE_PANEL_ID, MAX_AUTO_ROLES } from "@lib/settings/settings.constants";
import { roleValue, settingsScreen } from "@lib/settings/settingsScreen.util";

/** Auto-roles, as a pre-ticked menu rather than `add` and `remove` subcommands. */

interface AutoRolePanelState {
	roleIds: string[];
	/** Roles the bot cannot actually assign, so the panel can say so. */
	unusable?: string[];
	note?: string;
}

export function autoRolePanel(state: AutoRolePanelState, ownerId: string): ContainerMessage {
	const unusable = state.unusable ?? [];

	return settingsScreen({
		id: AUTOROLE_PANEL_ID,
		ownerId,
		category: "settings",
		title: "⁇  رتب آلية",
		status:
			state.roleIds.length === 0
				? "لا يُعطى أعضاء جدد أي شيء بعد إختاروا الرتب أدناه."
				: `يتم إعطاء أعضاء جدد ${roleValue(state.roleIds)}.`,
		...(state.note !== undefined ? { note: state.note } : {}),
		rows:
			unusable.length === 0
				? []
				: [
						{
							label: "لا أستطيع تعيين هذه",
							value: `${roleValue(unusable)}\nMove my role above them in Server Settings → Roles, or deselect them.`,
						},
					],
		pickers: [
			{
				label: "الرتب المقدمة على المشاركة",
				hint: "ما يتم تحديده هو ما يحصل عليه الأعضاء الجدد - إزالة دور لوقف إعطائه.",
				control: row(
					roleSelect({
						id: customId(AUTOROLE_PANEL_ID, "roles", ownerId),
						placeholder: "رتب لتعطية أعضاء جدد..",
						minValues: 0,
						maxValues: MAX_AUTO_ROLES,
						defaultRoleIds: state.roleIds,
					}),
				),
			},
		],
		actions: [
			{
				action: "clear",
				label: "لا تعطيني شيئاً",
				style: ButtonStyle.Danger,
				disabled: state.roleIds.length === 0,
			},
		],
		footer: "تطبق في اللحظة التي ينضم فيها شخص ما لا يمكن منح الرتب التي يتم إدارتها بالتكامل.",
	});
}
