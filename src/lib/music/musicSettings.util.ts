import {
	getMusicSettings,
	saveMusicSettings,
	type StoredMusicSettings,
} from "@database/repositories/musicSettingsRepository";
import { MUSIC_LIMITS, type MusicPatch, type MusicSettings } from "@testify/shared";

/** Who is allowed to drive the player in a server, and whether it runs there at all. */

export { MUSIC_LIMITS };

/** A server with no record gets the system on and open to everybody, which is what a fresh install expects. */
export function normaliseMusicSettings(stored: StoredMusicSettings): MusicSettings {
	return {
		enabled: stored?.enabled ?? true,
		djRoleIds: stored?.djRoleIds ?? [],
		configured: stored !== null,
	};
}

/** No roles chosen means the player is open; otherwise one of them is the ticket. */
function isDj(settings: Pick<MusicSettings, "djRoleIds">, roleIds: readonly string[]): boolean {
	if (settings.djRoleIds.length === 0) return true;

	return settings.djRoleIds.some((roleId) => roleIds.includes(roleId));
}

/** Why the music system refused, or null; a manager can always reach the player, so a server cannot lock itself out. */
export function musicRefusal(
	settings: MusicSettings,
	member: { roleIds: readonly string[]; manager: boolean },
): string | null {
	if (!settings.enabled) {
		return "نظام الموسيقى مغلق في هذا السيرفر. أي شخص مع إدارة السيرفر يمكن أن يعيد تشغيله `/music system`.";
	}

	if (member.manager || isDj(settings, member.roleIds)) return null;

	return "تحتاجين دور الـ (دي جي) للاستخدام للأوامر الموسيقية هنا اسأل شخص من \"مدير السيرفر\" أي دور هذا.";
}

export async function readMusicSettings(guildId: string): Promise<MusicSettings> {
	return normaliseMusicSettings(await getMusicSettings(guildId));
}

/** Writes only what the patch carries, so a role change cannot silently flip the switch beside it. */
export async function applyMusicSettings(
	guildId: string,
	patch: MusicPatch,
	actorId: string | null,
): Promise<MusicSettings> {
	const current = await readMusicSettings(guildId);
	const next: MusicSettings = {
		enabled: patch.enabled ?? current.enabled,
		djRoleIds: (patch.djRoleIds ?? current.djRoleIds).slice(0, MUSIC_LIMITS.maxDjRoles),
		configured: true,
	};

	await saveMusicSettings(guildId, { enabled: next.enabled, djRoleIds: next.djRoleIds }, actorId);

	return next;
}
