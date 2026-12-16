import { ButtonStyle } from "discord.js";
import { customId } from "@core/button";
import { button, channelSelect, option, row, select, selectRow } from "@lib/discord/components.util";
import { container, containerMessage, divider, text } from "@lib/discord/containers.util";
import { type ContainerMessage, type ContainerPart } from "@lib/discord/discord.types";
import { AUDIT_EVENT_LABELS } from "@lib/moderation/auditLabels.util";
import { AUDIT_PANEL_ID } from "@lib/moderation/moderation.constants";
import { type AuditDraft, type AuditPanelState } from "@lib/moderation/moderation.types";
import { AUDIT_EVENTS, type AuditEvent, collapseEnabled, isAuditEvent, resolveEnabled } from "@testify/shared";

/** Audit logging, as a panel you click rather than a list you type. */

/** Stands in for "no channel yet", because a custom ID part cannot be empty. */
const NO_CHANNEL = "-";

export { collapseEnabled, isAuditEvent, resolveEnabled };

/** Eighteen event names do not fit in a custom ID, but eighteen bits do: one per event, in base 36. */
export function encodeEvents(events: AuditEvent[]): string {
	let mask = 0;
	for (const event of events) mask |= 1 << AUDIT_EVENTS.indexOf(event);
	return mask.toString(36);
}

export function decodeEvents(token: string): AuditEvent[] {
	const mask = Number.parseInt(token, 36);
	if (Number.isNaN(mask) || mask <= 0) return [];

	return AUDIT_EVENTS.filter((_, index) => (mask & (1 << index)) !== 0);
}

/** Reads a draft back out of a custom ID's arguments. */
export function decodeDraft(args: string[]): AuditDraft {
	const [channelId = NO_CHANNEL, events = "0"] = args;
	return { channelId: channelId === NO_CHANNEL ? null : channelId, events: decodeEvents(events) };
}

export function hasUnsavedChanges(saved: AuditPanelState, draft: AuditDraft): boolean {
	if (saved.channelId !== draft.channelId) return true;

	const stored = resolveEnabled(saved.enabled);
	return stored.length !== draft.events.length || draft.events.some((event) => !stored.includes(event));
}

function labelsOf(events: AuditEvent[]): string {
	return events.map((event) => AUDIT_EVENT_LABELS[event].label).join(", ");
}

/** Every control carries the draft, so the next interaction knows what is on screen. */
function controlId(action: string, state: AuditPanelState, ownerId: string): string {
	const events = encodeEvents(resolveEnabled(state.enabled));
	return customId(AUDIT_PANEL_ID, action, state.channelId ?? NO_CHANNEL, events, ownerId);
}

function summary(state: AuditPanelState): string {
	if (state.channelId === null) {
		return (
			"## 📋 Audit logging\n" +
			"اختر قناة أدناه لبدء تسجيل الأحداث السيرفر.\n" +
			`-# ${AUDIT_EVENTS.length} أنواع الأحداث المتاحة`
		);
	}

	const active = resolveEnabled(state.enabled);
	const scope = state.enabled.includes("all") ? "**every event**" : `**${active.length}** of ${AUDIT_EVENTS.length}`;

	if (state.dirty === true) {
		return (
			"## 📋 Audit logging\n" +
			`جاهز لتحديد المعلومات ${scope} إلى <#${state.channelId}>.
` +
			"-#  ⁇ ️ لا شيء يتم حفظه بعد - اضغط **حفظ** لتنفيذ هذه التغييرات."
		);
	}

	return (
		"## 📋 Audit logging\n" +
		`التقطيع ${scope} إلى <#${state.channelId}>.
` +
		(active.length === 0 ? "-#  ⁇ ️ لا يوجد أحداث مختارة، لذا لن يتم تسجيل أي شيء." : `-# ${labelsOf(active)}`)
	);
}

export function auditPanel(state: AuditPanelState, ownerId: string): ContainerMessage {
	const active = resolveEnabled(state.enabled);
	const noChannel = state.channelId === null;

	return containerMessage(
		container({
			category: "settings",
			parts: [
				text(summary(state)),
				...(typeof state.hint === "string" ? [text(`-# ${state.hint}`)] : []),
				divider(),
				row(
					channelSelect({
						id: controlId("channel", state, ownerId),
						placeholder: noChannel ? "اختر قناة التسجيل" : "-حرك السجل إلى مكان آخر",
					}),
				),
				selectRow(
					select({
						id: controlId("events", state, ownerId),
						placeholder: "اختر أي أحداث تسجيل..",
						// Zero logs nothing without losing the configured channel.
						minValues: 0,
						maxValues: AUDIT_EVENTS.length,
						disabled: noChannel,
						options: AUDIT_EVENTS.map((event) =>
							option({
								label: AUDIT_EVENT_LABELS[event].label,
								value: event,
								description: AUDIT_EVENT_LABELS[event].describes,
								selected: active.includes(event),
							}),
						),
					}),
				),
				row(
					button({
						id: controlId("save", state, ownerId),
						label: "حفظ",
						style: ButtonStyle.Success,
						disabled: noChannel || state.dirty !== true,
					}),
					button({
						id: controlId("all", state, ownerId),
						label: "سجل كل شيء",
						disabled: noChannel || active.length === AUDIT_EVENTS.length,
					}),
					button({
						id: controlId("none", state, ownerId),
						label: "إلغاء التحديد",
						disabled: noChannel || active.length === 0,
					}),
					button({
						id: controlId("off", state, ownerId),
						label: "تعطيل",
						style: ButtonStyle.Danger,
						disabled: noChannel,
					}),
				),
			],
		}),
	);
}

/** What Save renders: the configuration as written, with nothing still pending. */
export function auditSavedPanel(state: AuditPanelState, ownerId: string): ContainerMessage {
	const active = resolveEnabled(state.enabled);
	const scope = state.enabled.includes("all")
		? "**كل حدث**"
		: `**${active.length}** من ${AUDIT_EVENTS.length} أنواع الأحداث`;

	const parts: ContainerPart[] =
		active.length === 0
			? [
					text(
						"## ⚠️ Audit logging saved, but silent\n" +
							`لا يتم اختيار أي أحداث، لذلك لن يتم تسجيل الدخول إلى <#${state.channelId}>.
` +
							"-# اضغط على إصدار لتحديد بعضها، أو إيقاف لإيقاف تسجيل التسجيل تماما.",
					),
				]
			: [
					text(`## ✅ سجلات المراجعة نشطة
إرسال ${scope} إلى <#${state.channelId}>.`),
					divider(),
					text(`**الآن، إزالة الأشجار**
${labelsOf(active)}`),
				];

	parts.push(
		divider(),
		row(
			button({ id: controlId("edit", state, ownerId), label: "تعديل", style: ButtonStyle.Primary }),
			button({ id: controlId("off", state, ownerId), label: "تعطيل", style: ButtonStyle.Danger }),
		),
	);

	return containerMessage(container({ category: "settings", parts }));
}
