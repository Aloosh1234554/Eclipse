import { ButtonStyle } from "discord.js";
import { customId } from "@core/button";
import { type StoredRoleMenu } from "@database/repositories/roleMenuRepository";
import { button, channelSelect, option, roleSelect, row, select } from "@lib/discord/components.util";
import {
	container,
	containerMessage,
	divider,
	sectionWithButton,
	text,
	withoutPings,
} from "@lib/discord/containers.util";
import { type ContainerMessage, type ContainerPart } from "@lib/discord/discord.types";
import { ROLE_MENU_ADMIN_ID, ROLE_MENU_ID } from "@lib/roles/roles.constants";
import { settingsScreen, type ScreenAction, type ScreenRow } from "@lib/settings/settingsScreen.util";
import { ROLE_MENU_LIMITS } from "@testify/shared";

/** A role on a menu as one member sees it: whether they hold it, and whether the bot can hand it out at all. */
export interface OfferedRole {
	id: string;
	name: string;
	held: boolean;
	available: boolean;
}

function holdLine(menu: Pick<StoredRoleMenu, "mode">): string {
	return menu.mode === "one" ? "يمكنك أن تمسك واحدة من هذه في كل مرة." : "اختر ما تشاء.";
}

/** The message members see in the channel; their own choices happen privately, so it is the same for everybody. */
/** The role list is mentions, which must render as names without pinging every holder. */
export function roleMenuPost(menu: StoredRoleMenu): ContainerMessage & { allowedMentions: { parse: [] } } {
	const parts: ContainerPart[] = [text(`## ${menu.title}`)];
	if (menu.description !== "") parts.push(text(menu.description));

	parts.push(
		divider(),
		text(menu.roleIds.map((roleId) => `<@&${roleId}>`).join("\n")),
		row(
			button({
				id: customId(ROLE_MENU_ID, "open", menu.id),
				label: "اختروا رتبكم",
				emoji: "🎭",
				style: ButtonStyle.Primary,
			}),
		),
		text(`-# ${holdLine(menu)} اختيارك مجدداً يغير ما لديك.`),
	);

	return withoutPings(containerMessage(container({ category: "settings", parts })));
}

/** What a member gets on pressing the post: the menu pre-ticked with the roles they already hold. */
export function roleMenuPicker(menu: StoredRoleMenu, roles: OfferedRole[], note?: string): ContainerMessage {
	const offered = roles.filter((role) => role.available);
	const missing = roles.filter((role) => !role.available);
	const parts: ContainerPart[] = [text(`## ${menu.title}
${holdLine(menu)} ما هو مُتَمَرّدُ هو ما لديك.`)];

	if (note !== undefined) parts.push(text(`-# ${note}`));

	if (offered.length === 0) {
		parts.push(text("لا يمكن توزيع أي من هذه الرتب الآن اطلب من مديرك أن يبحث عن القائمة."));
	} else {
		// Discord refuses a single-choice menu with two defaults, so only the first held role is shown ticked.
		const firstHeld = offered.find((role) => role.held)?.id;
		const ticked = (role: OfferedRole): boolean => (menu.mode === "one" ? role.id === firstHeld : role.held);

		parts.push(
			row(
				select({
					id: customId(ROLE_MENU_ID, "pick", menu.id),
					placeholder: "اختر رتبك…",
					minValues: 0,
					maxValues: menu.mode === "one" ? 1 : offered.length,
					options: offered.map((role) => option({ label: role.name, value: role.id, selected: ticked(role) })),
				}),
			),
		);
	}

	if (missing.length > 0) {
		parts.push(text(`-# ليس في العرض الآن: ${missing.map((role) => role.name).join(", ")}.`));
	}

	return containerMessage(container({ category: "settings", parts }));
}

export function pickNote(names: { added: string[]; removed: string[]; refused: string[] }): string {
	const lines: string[] = [];
	if (names.added.length > 0) lines.push(`Added ${names.added.join(", ")}.`);
	if (names.removed.length > 0) lines.push(`Removed ${names.removed.join(", ")}.`);
	if (names.refused.length > 0) lines.push(`لم يستطع تغيير ${names.refused.join(", ")}.`);

	return lines.length === 0 ? "لم يتغيّر شيء." : lines.join(" ");
}

/** Every menu in the server, each with its own Edit button. */
export function roleMenuHub(
	menus: StoredRoleMenu[],
	ownerId: string,
	note?: string,
): ContainerMessage & { allowedMentions: { parse: [] } } {
	const full = menus.length >= ROLE_MENU_LIMITS.maxPerGuild;
	const parts: ContainerPart[] = [
		text(
			`##  ⁇  قائمة الرتب
${menus.length === 0
					? "None yet. Make one, then post it where members will see it."
					: `${String(menus.length)} of ${String(ROLE_MENU_LIMITS.maxPerGuild)} menus.`}`,
		),
	];
	if (note !== undefined) parts.push(text(`-# ${note}`));

	for (const menu of menus) {
		const roles = `${String(menu.roleIds.length)} ${menu.roleIds.length === 1 ? "role" : "roles"}`;
		const where = menu.messageId === null ? "not posted yet" : "posted";

		parts.push(
			sectionWithButton(
				`**${menu.title}**\n<#${menu.channelId}> · ${roles} · ${where}`,
				button({ id: customId(ROLE_MENU_ADMIN_ID, "edit", menu.id, ownerId), label: "تعديل" }),
			),
		);
	}

	parts.push(
		row(
			button({
				id: customId(ROLE_MENU_ADMIN_ID, "new", ownerId),
				label: "قائمة جديدة",
				emoji: "➕",
				style: ButtonStyle.Success,
				disabled: full,
			}),
		),
		text(
			full
				? "-# هذا عدد القوائم التي يمكن أن يكون لها السيرفر."
				: "-# يختار الأعضاء من قائمة الطعام بأنفسهم. لا يمكن أبداً تقديم رتب تدير أو إدارة.",
		),
	);

	return withoutPings(containerMessage(container({ category: "settings", parts })));
}

interface RoleMenuEditorState {
	menu: StoredRoleMenu;
	/** Lines naming each role a pick refused, and why. */
	refused?: string[];
	note?: string;
	confirmingDelete?: boolean;
}

/** One menu: its wording, who may hold what, the roles on offer and where it is posted — each applied on the press. */
export function roleMenuEditor(
	state: RoleMenuEditorState,
	ownerId: string,
): ContainerMessage & { allowedMentions: { parse: [] } } {
	const { menu } = state;
	const args = [menu.id];
	const posted = menu.messageId !== null;

	const rows: ScreenRow[] = [
		{
			label: "النص",
			value: menu.description === "" ? "_No description._" : menu.description.slice(0, 300),
			action: { action: "text", label: "تحرير النص", args },
		},
		{
			label: "الأعضاء يُمكن أن يحملون",
			value: menu.mode === "one" ? "دور واحد من هذا القائمة" : "أي عدد من هذه الرتب",
			action: { action: "mode", label: menu.mode === "one" ? "اسمحوا للعديد" : "اسمحوا لي واحد فقط", args },
		},
	];
	if ((state.refused ?? []).length > 0) {
		rows.push({ label: "⁇ ️ لم يتم إضافة", value: (state.refused ?? []).join("\n") });
	}

	const actions: ScreenAction[] = state.confirmingDelete
		? [
				{ action: "delete-yes", label: "إزالة", style: ButtonStyle.Danger, args },
				{ action: "delete-no", label: "إحتفظ بها", args },
			]
		: [
				{
					action: "post",
					label: posted ? "تحديث المقال" : "Post",
					style: ButtonStyle.Success,
					disabled: menu.roleIds.length === 0,
					args,
				},
				{ action: "delete", label: "حذف", style: ButtonStyle.Danger, args },
				{ action: "hub", label: "جميع القوائم" },
			];

	let status = posted
		? `نشرت في <#${menu.channelId}>كل تغيير هنا يُحديثه.`
		: `لم يتم نشرها بعد، إنه يذهب إلى <#${menu.channelId}> عندما تضغط على "بوس".`;
	if (state.confirmingDelete) status = "Delete this menu? Its post comes down too, and nobody loses a role they hold.";

	return withoutPings(
		settingsScreen({
			id: ROLE_MENU_ADMIN_ID,
			ownerId,
			category: "settings",
			title: `🎭 ${menu.title}`,
			status,
			...(state.note !== undefined ? { note: state.note } : {}),
			rows,
			pickers: [
				{
					label: "الرتب التي تقدم",
					hint: "ما يتم التبديل عليه في القائمة، يتم رفض دور فوقك أو لي، أو واحد يدير،.",
					control: row(
						roleSelect({
							id: customId(ROLE_MENU_ADMIN_ID, "roles", menu.id, ownerId),
							placeholder: "الرتب التي يختارها الأعضاء",
							minValues: 0,
							maxValues: ROLE_MENU_LIMITS.maxRoles,
							defaultRoleIds: menu.roleIds,
						}),
					),
				},
				{
					label: "نشرت في",
					control: row(
						channelSelect({
							id: customId(ROLE_MENU_ADMIN_ID, "channel", menu.id, ownerId),
							placeholder: "القناة لتناول الطعام",
							defaultChannelIds: [menu.channelId],
						}),
					),
				},
			],
			actions,
		}),
	);
}
