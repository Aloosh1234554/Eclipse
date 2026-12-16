import { ButtonStyle } from "discord.js";
import { customId } from "@core/button";
import { button, roleSelect, row } from "@lib/discord/components.util";
import { container, containerMessage, divider, text, withoutPings } from "@lib/discord/containers.util";
import { type ContainerMessage, type ContainerPart } from "@lib/discord/discord.types";
import { MUSIC_ID } from "@lib/music/music.constants";
import { MUSIC_LIMITS } from "@lib/music/musicSettings.util";
import { type MusicSettings } from "@testify/shared";

/** Whether the music system runs in this server, and which roles may drive it. */

export function djLine(settings: MusicSettings): string {
	if (settings.djRoleIds.length === 0) return "أي شخص في السيرفر يمكن استخدام اللاعب.";

	return `فقط هذه الرتب يمكن استخدام اللاعب: ${settings.djRoleIds.map((roleId) => `<@&${roleId}>`).join(" ")}`;
}

export function musicSystemPanel(
	settings: MusicSettings,
	userId: string,
	note?: string,
): ContainerMessage & { allowedMentions: { parse: [] } } {
	const parts: ContainerPart[] = [text("##  ⁇ ️ نظام الموسيقى")];

	if (note !== undefined) parts.push(text(`-# ${note}`));

	parts.push(
		text(
			settings.enabled
				? "**مفعّل.** `/play` و `/music` هناك عناصر التحكم في هذا السيرفر."
				: "**متوقف.** كل أمر موسيقي يرفض هنا حتى يتم تشغيله مرة أخرى.",
		),
		row(
			button({
				id: customId(MUSIC_ID, settings.enabled ? "system-off" : "system-on", userId),
				label: settings.enabled ? "تعطيل" : "تفعيل",
				emoji: settings.enabled ? "🚫" : "✅",
				style: settings.enabled ? ButtonStyle.Danger : ButtonStyle.Success,
			}),
		),
		divider(),
		text("###  ⁇  دورات الـ \"دي جي\""),
		text(djLine(settings)),
		// Pre-ticked, so removing a role is deselecting it rather than a second control to find.
		row(
			roleSelect({
				id: customId(MUSIC_ID, "djroles", userId),
				placeholder: "أتركها فارغة ليتم استخدامها لأي شخص",
				minValues: 0,
				maxValues: MUSIC_LIMITS.maxDjRoles,
				defaultRoleIds: settings.djRoleIds,
			}),
		),
		text("-# أي شخص مع إدارة السيرفر يمكن دائما استخدام اللاعب، مهما كان المختار هنا."),
	);

	return withoutPings(containerMessage(container({ category: "music", parts })));
}
