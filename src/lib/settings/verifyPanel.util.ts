import { ButtonStyle } from "discord.js";
import { customId } from "@core/button";
import { type VerifySettings } from "@database/models/verification.schema";
import { button, channelSelect, roleSelect, row } from "@lib/discord/components.util";
import { container, containerMessage, divider, text } from "@lib/discord/containers.util";
import { type ContainerMessage, type ContainerPart } from "@lib/discord/discord.types";
import { formatNumber } from "@lib/format/format.util";
import { VERIFY_PANEL_ID } from "@lib/settings/settings.constants";
import { type VerifyConfig } from "@lib/settings/settings.types";

/** Setting up verification, as one screen rather than a command with three required options. */

export const DEFAULT_VERIFY_MESSAGE = "اضغط الزر أدناه للتحقق من عضويتك وفتح باقي قنوات السيرفر.";

export type StoredVerifySettings = Omit<VerifySettings, "message"> & Partial<Pick<VerifySettings, "message">>;

export function normaliseVerify(settings: StoredVerifySettings | null): VerifyConfig {
	if (settings === null) {
		return { channelId: null, roleId: null, messageId: null, message: DEFAULT_VERIFY_MESSAGE, verifiedCount: 0 };
	}

	return {
		channelId: settings.channelId,
		roleId: settings.roleId,
		messageId: settings.messageId,
		// `?? ""` would render an empty panel, so a blank stored value falls back too.
		message: settings.message === undefined || settings.message === "" ? DEFAULT_VERIFY_MESSAGE : settings.message,
		verifiedCount: settings.verifiedIds.length,
	};
}

interface VerifyPanelState {
	config: VerifyConfig;
	/** True when the bot cannot hand out the chosen role, so the panel can say so. */
	roleTooHigh?: boolean;
	note?: string;
}

/** Everything needed before the public panel is worth posting. */
export function isReady(config: VerifyConfig): boolean {
	return config.channelId !== null && config.roleId !== null;
}

function control(action: string, ownerId: string): string {
	return customId(VERIFY_PANEL_ID, action, ownerId);
}

function summary(state: VerifyPanelState): string {
	const { config } = state;

	if (!isReady(config)) {
		const missing = [
			config.channelId === null ? "a channel" : null,
			config.roleId === null ? "a role to grant" : null,
		].filter((part): part is string => part !== null);

		return (
			"## 🛡️ Verification\n" +
			`لم يتم إعدادها بعد - لا تزال بحاجة ${missing.join(" and ")}.
` +
			"-# الأعضاء الجدد يضغطون على زر، وتكتبون رمزًا قصيرًا، ويحصلون على الدور."
		);
	}

	const posted = config.messageId === null ? "لم تُنشر بعد." : "اللوحة مُعَرَّفَة.";

	return (
		"## 🛡️ Verification\n" +
		`الأعضاء يُحققون في <#${config.channelId}> ويتم إعطائها <@&${config.roleId}>.
` +
		`-# ${posted} **${formatNumber(config.verifiedCount)}** تم التحقق من ذلك حتى الآن.`
	);
}

export function verifyPanel(state: VerifyPanelState, ownerId: string): ContainerMessage {
	const { config } = state;
	const ready = isReady(config);

	const parts: ContainerPart[] = [text(summary(state))];
	if (state.note !== undefined) parts.push(text(`-# ${state.note}`));

	// The setup would look complete while every verification failed at the last step.
	if (state.roleTooHigh === true) {
		parts.push(
			text(
				"⚠️ **هذا الرتبة يقع فوقي**، لذا لا يمكنني إعطائها لأي شخص. " +
					"قم بنقل دوري أعلى في إعدادات السيرفر → رتب، أو اختر واحد أقل.",
			),
		);
	}

	parts.push(
		divider(),
		text(`**يقول اللجنة**
>>> ${config.message}`),
		divider(),
		// Captioned, because two stacked menus look identical once something is chosen.
		text("**قناة اللوحة**\n-# حيث العضو يجد زر التحقق."),
		row(
			channelSelect({
				id: control("channel", ownerId),
				placeholder: "ضع لوحة التحقق في..",
				...(config.channelId !== null ? { defaultChannelIds: [config.channelId] } : {}),
			}),
		),
		divider({ spacer: true }),
		text("**الرتبة المحقق**\n- # بالنظر إلى اللحظة التي يمر بها شخص ما."),
		row(
			roleSelect({
				id: control("role", ownerId),
				placeholder: "أعطني هذا الرتبة بمجرد التحقق..",
				...(config.roleId !== null ? { defaultRoleIds: [config.roleId] } : {}),
			}),
		),
		row(
			button({ id: control("edit", ownerId), label: "تحرير النص" }),
			button({
				id: control("post", ownerId),
				label: config.messageId === null ? "نشر اللوحة" : "تحديث اللوحة",
				style: ButtonStyle.Success,
				disabled: !ready,
			}),
			button({
				id: control("off", ownerId),
				label: "تعطيل",
				style: ButtonStyle.Danger,
				disabled: !ready && config.messageId === null,
			}),
		),
	);

	return containerMessage(container({ category: "settings", parts }));
}
