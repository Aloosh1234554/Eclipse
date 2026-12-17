import { type Guild, type GuildMember, type MessageCreateOptions, PermissionFlagsBits } from "discord.js";
import { type TestifyClient } from "@core/client";
import { toError, UserFacingError } from "@core/errors";
import { getRaidSettings, type RaidSettingsOnDisk, saveRaidSettings } from "@database/repositories/raidRepository";
import { recordAction } from "@lib/bot/shardlens.util";
import { canPostIn } from "@lib/discord/channels.util";
import { embed } from "@lib/discord/embeds.util";
import { discordTime } from "@lib/format/format.util";
import { holdUntil, joinWatch, type JoinWatch, type Spike, type WatchedJoin } from "@lib/raid/raid.util";
import { pingProblem } from "@lib/roles/roleReach.util";
import {
	accountAgeMinutes,
	DEFAULT_RAID,
	type RaidOverview,
	type RaidPatch,
	raidHasWork,
	type RaidSettings,
} from "@testify/shared";

/** A server's raid protection: its settings, the hold on a young account, and what staff are told. */

/** A record written before minutes keeps its age in days, which is read here and nowhere else. */
export function ageOnDisk(stored: RaidSettingsOnDisk | null): number {
	if (stored?.minAccountAgeMinutes !== undefined) return stored.minAccountAgeMinutes;
	if (stored?.minAccountAgeDays !== undefined) return stored.minAccountAgeDays * 1_440;
	return DEFAULT_RAID.minAccountAgeMinutes;
}

export function normaliseRaid(stored: RaidSettingsOnDisk | null): RaidSettings {
	return {
		enabled: stored?.enabled ?? DEFAULT_RAID.enabled,
		alertChannelId: stored?.alertChannelId ?? null,
		pingRoleId: stored?.pingRoleId ?? null,
		minAccountAgeMinutes: ageOnDisk(stored),
		spikeJoins: stored?.spikeJoins ?? DEFAULT_RAID.spikeJoins,
		spikeMinutes: stored?.spikeMinutes ?? DEFAULT_RAID.spikeMinutes,
	};
}

export function overviewOf(guild: Guild, settings: RaidSettings): RaidOverview {
	const me = guild.members.me;
	const role = settings.pingRoleId === null ? null : guild.roles.cache.get(settings.pingRoleId);

	return {
		...settings,
		canSend: settings.alertChannelId !== null && canPostIn(guild, settings.alertChannelId),
		canHold: me?.permissions.has(PermissionFlagsBits.ModerateMembers) === true,
		canPing:
			settings.pingRoleId === null ||
			role?.mentionable === true ||
			me?.permissions.has(PermissionFlagsBits.MentionEveryone) === true,
	};
}

export async function readRaidOverview(guild: Guild): Promise<RaidOverview> {
	return overviewOf(guild, normaliseRaid(await getRaidSettings(guild.id)));
}

/** A channel and a role are checked as they are chosen; taking away the last thing to do turns it off. */
export async function applyRaidSettings(
	guild: Guild,
	patch: RaidPatch,
	updatedBy: string | null,
	mentionsEveryRole: boolean,
): Promise<RaidOverview> {
	const current = normaliseRaid(await getRaidSettings(guild.id));
	const next: RaidSettings = {
		enabled: patch.enabled ?? current.enabled,
		alertChannelId: patch.alertChannelId === undefined ? current.alertChannelId : patch.alertChannelId,
		pingRoleId: patch.pingRoleId === undefined ? current.pingRoleId : patch.pingRoleId,
		minAccountAgeMinutes: patch.minAccountAgeMinutes ?? current.minAccountAgeMinutes,
		spikeJoins: patch.spikeJoins ?? current.spikeJoins,
		spikeMinutes: patch.spikeMinutes ?? current.spikeMinutes,
	};

	if (patch.alertChannelId !== undefined && patch.alertChannelId !== null && !canPostIn(guild, patch.alertChannelId)) {
		throw new UserFacingError("لا أستطيع إرسال التنبيهات في هذه القناة. اختر قناة يمكنني الكتابة فيها.");
	}
	if (patch.pingRoleId !== undefined && patch.pingRoleId !== null) {
		if (patch.pingRoleId === guild.id) throw new UserFacingError("اختر رتبة للمشرفين. لا يمكن تنبيه @everyone.");
		const role = guild.roles.cache.get(patch.pingRoleId);
		if (role === undefined) throw new UserFacingError("هذه الرتبة غير موجودة في السيرفر.");
		const problem = patch.pingRoleId === current.pingRoleId ? null : pingProblem(role, mentionsEveryRole);
		if (problem !== null) throw new UserFacingError(problem);
	}
	if (patch.enabled === true && !raidHasWork(next)) {
		throw new UserFacingError("حدّد الحد الأدنى لعمر الحساب أو اختر قناة التنبيهات قبل تفعيل الحماية من الرايد.");
	}

	await saveRaidSettings(guild.id, { ...next, enabled: next.enabled && raidHasWork(next) }, updatedBy);
	return readRaidOverview(guild);
}

type HoldOutcome =
	{ held: true; until: number } | { held: false; reason: "permission" | "outranked" | "refused" } | null;

const durationUnits = (
	[
		["day", 1440],
		["hour", 60],
		["minute", 1],
	] as const
).map(([unit, size]) => ({
	size,
	format: new Intl.NumberFormat("ar", { style: "unit", unit, unitDisplay: "long" }),
}));

/** Format the account age without losing partial hours or days. */
export function ageWords(minutes: number): string {
	if (minutes < 1) return "أقل من دقيقة";
	const parts: string[] = [];
	let remaining = minutes;
	for (const { size, format } of durationUnits) {
		const n = Math.floor(remaining / size);
		if (n > 0) parts.push(format.format(n));
		remaining %= size;
	}
	return parts.join(" و");
}

/** The note a held member is sent, since a timeout on its own does not say why. */
function heldNotice(guildName: string, minAccountAgeMinutes: number, until: number): string {
	return [
		`فرض سيرفر **${guildName}** تقييدًا مؤقتًا لأن عمر حسابك أقل من ${ageWords(minAccountAgeMinutes)}.`,
		`يمكنك القراءة الآن. ينتهي التقييد تلقائيًا في ${discordTime(until)} (${discordTime(until, "R")}).`,
	].join("\n");
}

/** Times out an account younger than the server's minimum until it is old enough; null when nothing applies. */
export async function holdNewAccount(
	member: GuildMember,
	settings: Pick<RaidSettings, "minAccountAgeMinutes">,
	now: number = Date.now(),
): Promise<HoldOutcome> {
	if (member.user.bot) return null;

	const until = holdUntil(member.user.createdTimestamp, settings.minAccountAgeMinutes, now);
	if (until === null) return null;

	if (member.guild.members.me?.permissions.has(PermissionFlagsBits.ModerateMembers) !== true) {
		return { held: false, reason: "permission" };
	}
	if (!member.moderatable) return { held: false, reason: "outranked" };

	const age = accountAgeMinutes(member.user.createdTimestamp, now);
	const reason = `الحماية من الرايد · عمر الحساب ${ageWords(age)} والحد الأدنى ${ageWords(settings.minAccountAgeMinutes)}.`;
	const held = await member.timeout(until - now, reason).then(
		() => true,
		() => false,
	);
	if (!held) return { held: false, reason: "refused" };

	await member.send(heldNotice(member.guild.name, settings.minAccountAgeMinutes, until)).catch(() => undefined);
	return { held: true, until };
}

const WHY_NOT: Record<Exclude<HoldOutcome, null | { held: true }>["reason"], string> = {
	permission: "أحتاج إلى صلاحية الإشراف على الأعضاء (Moderate Members).",
	outranked: "لا أستطيع تقييد هذا العضو. راجع صلاحياته وترتيب الرتب.",
	refused: "رفض ديسكورد طلب التقييد.",
};

function joinLine(join: WatchedJoin, now: number): string {
	const mark = join.held === true ? " · **مقيّد مؤقتًا**" : join.held === false ? " · تعذّر التقييد" : "";
	return `<@${join.userId}> · ${join.username} · عمر الحساب ${ageWords(accountAgeMinutes(join.createdAt, now))}${mark}`;
}

/** One young account, told to staff when no spike is already being reported. */
function holdPost(member: GuildMember, outcome: Exclude<HoldOutcome, null>, now: number): MessageCreateOptions {
	const age = ageWords(accountAgeMinutes(member.user.createdTimestamp, now));

	return {
		embeds: [
			embed({
				category: "moderation",
				title: outcome.held ? "🛡️ تقييد حساب جديد" : "⚠️ تعذّر تقييد حساب جديد",
				description: outcome.held
					? `${member} (\`${member.id}\`) · عمر الحساب ${age}. ينتهي التقييد ${discordTime(outcome.until, "R")}. لرفعه مبكرًا استخدم \`/unmute\`.`
					: `${member} (\`${member.id}\`) · عمر الحساب ${age}. ${WHY_NOT[outcome.reason]}`,
				thumbnail: member.user.displayAvatarURL(),
			}),
		],
		allowedMentions: { parse: [] },
	};
}

/** The only post that pings anybody, and only the role a manager chose for it. */
export function spikePost(spike: Spike, settings: Pick<RaidSettings, "pingRoleId">, now: number): MessageCreateOptions {
	const lines = spike.newest.map((join) => joinLine(join, now));
	const more = spike.joins - spike.newest.length;
	if (more > 0) lines.push(`عدد المنضمين غير المعروضين هنا هو ${String(more)}.`);

	const held = spike.held === 0 ? "" : `\nعدد الحسابات التي قيّدها البوت مؤقتًا هو ${String(spike.held)}.`;

	return {
		...(settings.pingRoleId === null ? {} : { content: `<@&${settings.pingRoleId}>` }),
		embeds: [
			embed({
				category: "moderation",
				title: "🚨 تنبيه رايد محتمل",
				description: `رصدنا **${String(spike.joins)}** انضمامًا خلال ${ageWords(spike.minutes)}.${held}

${lines.join("\n")}`,
				fields: [
					{
						name: "إذا كان الانضمام الجماعي هجومًا",
						value:
							"أوقف الدعوات مؤقتًا أو ارفع مستوى التحقق من إعدادات السيرفر. لضبط عمر الحساب استخدم `/raid-protection`. لم يطرد البوت أي عضو ولم يحظر أحدًا.",
					},
				],
			}),
		],
		allowedMentions: settings.pingRoleId === null ? { parse: [] } : { roles: [settings.pingRoleId] },
	};
}

async function postAlert(client: TestifyClient, guild: Guild, channelId: string, message: MessageCreateOptions) {
	const channel = await guild.channels.fetch(channelId).catch(() => null);
	if (channel?.isSendable() !== true) return;

	await channel.send(message).catch((error: unknown) => {
		client.logger.warn({ err: toError(error), guildId: guild.id }, "[RAID] Could not post a raid alert");
	});
}

/** A join under raid protection: hold a young account, then tell staff about the hold or about a spike. */
export async function guardJoin(
	client: TestifyClient,
	member: GuildMember,
	watch: JoinWatch = joinWatch,
	now: number = Date.now(),
): Promise<void> {
	if (member.user.bot) return;

	try {
		const settings = normaliseRaid(await getRaidSettings(member.guild.id));
		if (!settings.enabled) return;

		const outcome = await holdNewAccount(member, settings, now);
		if (outcome?.held === true) recordAction(client, "raid_hold", member.guild.id);
		const spike = watch.record(
			member.guild.id,
			{
				userId: member.id,
				username: member.user.username,
				createdAt: member.user.createdTimestamp,
				at: now,
				...(outcome === null ? {} : { held: outcome.held }),
			},
			settings,
		);

		if (settings.alertChannelId === null) return;
		const message =
			spike !== null
				? spikePost(spike, settings, now)
				: outcome !== null && !watch.alerting(member.guild.id, now)
					? holdPost(member, outcome, now)
					: null;

		if (message !== null) await postAlert(client, member.guild, settings.alertChannelId, message);
	} catch (error) {
		client.logger.warn({ err: toError(error), guildId: member.guild.id }, "[RAID] Could not check a join");
	}
}
