import { ButtonStyle } from "discord.js";
import { customId } from "@core/button";
import { button, channelSelect, row } from "@lib/discord/components.util";
import { container, containerMessage, divider, text, withoutPings } from "@lib/discord/containers.util";
import { type ContainerMessage, type ContainerPart } from "@lib/discord/discord.types";
import { WELCOME_PANEL_ID } from "@lib/welcome/welcome.constants";
import { type WelcomeConfig } from "@lib/welcome/welcome.types";
import { PLACEHOLDER_HELP, WELCOME_PLACEHOLDERS } from "@lib/welcome/welcome.util";

/** Setting up the welcome system, as one screen you read and press. */

interface WelcomePanelState {
	/** `null` before anything is configured. */
	config: WelcomeConfig | null;
	note?: string;
}

const STYLE_LABELS = {
	text: "رسالة نصية",
	embed: "Embed",
	card: "بطاقة مصوّرة",
} as const;

function control(action: string, ownerId: string, ...args: (string | number)[]): string {
	return customId(WELCOME_PANEL_ID, action, ...args, ownerId);
}

function summary(config: WelcomeConfig | null): string {
	if (config === null) {
		return (
			"## 👋 Welcome messages\n" +
			"لا أحد قد استقبل بعد اختر قناة من أسفل وسأبدأ.\n" +
			"-يمكنك تغيير النص و النظرة بعد ذلك."
		);
	}

	return (
		"## 👋 Welcome messages\n" +
		`يتم الترحيب بالعضاء الجدد <#${config.channelId}> كـ **${STYLE_LABELS[config.style].toLowerCase()}**.
` +
		`-# ${backgroundNote(config)}`
	);
}

/** Only the image card has a background, so the other styles get told what they would gain by switching. */
function backgroundNote(config: WelcomeConfig): string {
	if (config.style !== "card") return "انقل إلى بطاقة الصورة للوصول إلى صورة مع اوتارهم.";

	return config.hasBackground ? "باستخدام صورتك الخلفية." : "باستخدام الخلفية الافتراضية.";
}

function placeholderHelp(): string {
	const rows = WELCOME_PLACEHOLDERS.map((token) => `\`${token}\` — ${PLACEHOLDER_HELP[token]}`).join("\n");
	return `**Placeholders**\n${rows}`;
}

export function welcomePanel(
	state: WelcomePanelState,
	ownerId: string,
): ContainerMessage & { allowedMentions: { parse: [] } } {
	const { config } = state;
	const off = config === null;

	const parts: ContainerPart[] = [text(summary(config))];
	if (state.note !== undefined) parts.push(text(`-# ${state.note}`));

	parts.push(divider());

	if (config !== null) {
		parts.push(text(`**الرسالة**
>>> ${config.message}`), divider({ spacer: true }), text(placeholderHelp()));
	}

	parts.push(
		divider(),
		text("**قناة التحية**\n-# حيث يتم نشر الترحيب عندما ينضم شخص ما."),
		row(
			channelSelect({
				id: control("channel", ownerId),
				placeholder: off ? "مرحباً بأعضاء جدد في.." : "-حرك التحية إلى مكان آخر",
				...(config !== null ? { defaultChannelIds: [config.channelId] } : {}),
			}),
		),
		row(
			button({
				id: control("style", ownerId, "text"),
				label: STYLE_LABELS.text,
				style: config?.style === "text" ? ButtonStyle.Primary : ButtonStyle.Secondary,
				disabled: off || config.style === "text",
			}),
			button({
				id: control("style", ownerId, "embed"),
				label: STYLE_LABELS.embed,
				style: config?.style === "embed" ? ButtonStyle.Primary : ButtonStyle.Secondary,
				disabled: off || config.style === "embed",
			}),
			button({
				id: control("style", ownerId, "card"),
				label: STYLE_LABELS.card,
				style: config?.style === "card" ? ButtonStyle.Primary : ButtonStyle.Secondary,
				disabled: off || config.style === "card",
			}),
		),
		row(
			button({
				id: control("edit", ownerId),
				label: "تعديل الرسالة",
				style: ButtonStyle.Success,
				disabled: off,
			}),
			button({ id: control("preview", ownerId), label: "معاينة", disabled: off }),
			button({
				id: control("clear-bg", ownerId),
				label: "إزالة الخلفية",
				// Only meaningful once a background exists and the card is what is shown.
				disabled: off || !config.hasBackground,
			}),
			button({
				id: control("off", ownerId),
				label: "تعطيل",
				style: ButtonStyle.Danger,
				disabled: off,
			}),
		),
	);

	if (config !== null && config.style === "card") {
		parts.push(
			text(
				"-# قم بتحميل خلفيتك الخاصة مع `/welcome background` - PNG أو JPG، مثاليًا 1024 × 400. " +
					"بدون واحد تستخدم البطاقة التراجع الافتراضي.",
			),
		);
	}

	return withoutPings(containerMessage(container({ category: "settings", parts })));
}
