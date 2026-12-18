import { ButtonStyle, type Guild } from "discord.js";
import { customId } from "@core/button";
import { UserFacingError } from "@core/errors";
import { type TicketSetupRecord } from "@database/models/tickets.schema";
import { getCardDesign } from "@database/repositories/commandToggleRepository";
import { countOpenTickets, getTicketSetup, saveTicketSetup } from "@database/repositories/ticketRepository";
import { renderHeader } from "@lib/canvas/eclipseCard.util";
import { button, row } from "@lib/discord/components.util";
import { embed } from "@lib/discord/embeds.util";
import { problemText } from "@lib/format/problemText.util";
import { pingProblem } from "@lib/roles/roleReach.util";
import { TICKET_ID } from "@lib/tickets/tickets.constants";
import { type TicketPatch, type TicketSettings, ticketBlocked } from "@testify/shared";

const DEFAULT_DESCRIPTION = "اضغط الزر لفتح تذكرة خاصة. سيتواصل معك فريق الدعم قريباً.";
const DEFAULT_LABEL = "فتح تذكرة";

/** `messageId` was added after the first records were written, so it is absent rather than null on those. */
type StoredTicketSetup = Omit<TicketSetupRecord, "messageId"> & { messageId?: string | null };

/** Older records store an unset destination as an empty string, which would otherwise count as chosen. */
const chosen = (id: string | undefined): string | null => (id === undefined || id === "" ? null : id);

export function normaliseTicketSetup(setup: StoredTicketSetup | null, openTickets = 0): TicketSettings {
	return {
		enabled: setup !== null,
		panelChannelId: chosen(setup?.channelId),
		categoryId: chosen(setup?.categoryId),
		transcriptChannelId: chosen(setup?.transcriptChannelId),
		staffRoleId: chosen(setup?.handlerRoleId),
		description: setup?.description ?? DEFAULT_DESCRIPTION,
		buttonLabel: setup?.buttonLabel ?? DEFAULT_LABEL,
		posted: (setup?.messageId ?? null) !== null,
		openTickets,
	};
}

export async function readTickets(guild: Guild): Promise<TicketSettings> {
	const [setup, open] = await Promise.all([getTicketSetup(guild.id), countOpenTickets(guild.id)]);

	return normaliseTicketSetup(setup, open);
}

/** Posts the panel, or edits the one already there, and answers with the message it left behind. */
export async function publishTicketPanel(
	guild: Guild,
	settings: TicketSettings,
	existingMessageId: string | null = null,
): Promise<string> {
	if (settings.panelChannelId === null) throw new UserFacingError("اختر قناة أولاً.");

	const channel = await guild.channels.fetch(settings.panelChannelId).catch(() => null);
	if (channel?.isSendable() !== true) {
		throw new UserFacingError("لم تعد لدي صلاحية النشر هنا. اختر قناة أخرى.");
	}

	const artwork =
		guild.members.me && channel.permissionsFor(guild.members.me).has("AttachFiles")
			? await renderHeader("مركز الدعم", "افتح تذكرة للتواصل مع فريق السيرفر", await getCardDesign(guild.id))
			: null;
	const payload = {
		...(artwork ? { files: [artwork] } : {}),
		embeds: [
			embed({
				category: "tickets",
				title: "تحتاج مساعدة؟",
				description: settings.description,
				image: artwork ? "attachment://eclipse.png" : undefined,
			}),
		],
		components: [
			row(
				button({
					id: customId(TICKET_ID, "open"),
					label: settings.buttonLabel,
					emoji: "🎫",
					style: ButtonStyle.Primary,
				}),
			),
		],
	};

	if (existingMessageId !== null) {
		const already = await channel.messages.fetch(existingMessageId).catch(() => null);
		if (already !== null) {
			await already.edit({ ...payload, attachments: [] });
			return already.id;
		}
	}

	return (await channel.send(payload)).id;
}

/** The staff role is pinged as each ticket opens, so it is one its chooser could ping, and never @everyone. */
export function staffRoleProblem(guild: Guild, roleId: string, mentionsEveryRole: boolean): string | null {
	if (roleId === guild.id) return "اختر رتبة مخصّصة لفريق الدعم. اختيار @everyone يكشف كل التذاكر لجميع الأعضاء.";
	const role = guild.roles.cache.get(roleId);
	return role === undefined ? "هذه الرتبة غير موجودة في السيرفر." : pingProblem(role, mentionsEveryRole);
}

/** Merges onto a fresh read, so two admins editing at once cannot overwrite each other's untouched fields. */
export async function applyTickets(
	guild: Guild,
	patch: TicketPatch,
	everyoneRoleId: string,
	mentionsEveryRole: boolean,
): Promise<{ settings: TicketSettings } | { problem: string }> {
	const current = await readTickets(guild);
	if (patch.staffRoleId !== undefined && patch.staffRoleId !== current.staffRoleId) {
		const problem = staffRoleProblem(guild, patch.staffRoleId, mentionsEveryRole);
		if (problem !== null) return { problem };
	}

	const next: TicketSettings = {
		...current,
		panelChannelId: patch.panelChannelId ?? current.panelChannelId,
		categoryId: patch.categoryId ?? current.categoryId,
		transcriptChannelId: patch.transcriptChannelId ?? current.transcriptChannelId,
		staffRoleId: patch.staffRoleId ?? current.staffRoleId,
		description: patch.description ?? current.description,
		buttonLabel: patch.buttonLabel ?? current.buttonLabel,
	};

	const problem = ticketBlocked(next);
	if (problem !== null) return { problem: problemText(problem) };

	// A panel posted in the old channel is not the panel in the new one, so its id cannot carry over.
	const moved = patch.panelChannelId !== undefined && patch.panelChannelId !== current.panelChannelId;
	const existing = moved ? null : ((await getTicketSetup(guild.id))?.messageId ?? null);
	const messageId = patch.publish === true ? await publishTicketPanel(guild, next, existing) : existing;

	await saveTicketSetup(guild.id, {
		channelId: next.panelChannelId ?? "",
		categoryId: next.categoryId ?? "",
		transcriptChannelId: next.transcriptChannelId ?? "",
		handlerRoleId: next.staffRoleId ?? "",
		everyoneRoleId,
		description: next.description,
		buttonLabel: next.buttonLabel,
		buttonEmoji: "🎫",
		messageId,
	});

	return { settings: { ...next, enabled: true, posted: messageId !== null } };
}
