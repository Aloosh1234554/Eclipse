import { ButtonStyle } from "discord.js";
import { customId } from "@core/button";
import { button, channelSelect, roleSelect, row } from "@lib/discord/components.util";
import {
	container,
	containerMessage,
	divider,
	sectionWithButton,
	text,
	withoutPings,
} from "@lib/discord/containers.util";
import { type ContainerMessage, type ContainerPart } from "@lib/discord/discord.types";
import { LEVEL_TABS, LEVEL_PANEL_ID } from "@lib/levelling/levelling.constants";
import { type LevelPanelState, type LevelTab } from "@lib/levelling/levelling.types";
import { LEVEL_LIMITS } from "@lib/levelling/levelling.util";

/** The levelling configuration as four tabs of controls. */

const TAB_LABELS: Record<LevelTab, string> = {
	overview: "Overview",
	boosts: "XP boosts",
	rewards: "مكافآت الرتب",
	ignores: "Ignored",
};

export function isLevelTab(value: string): value is LevelTab {
	return (LEVEL_TABS as readonly string[]).includes(value);
}

/** The tab is always the first argument, so every control knows which screen to re-render. */
function control(action: string, state: LevelPanelState, ownerId: string, ...args: (string | number)[]): string {
	return customId(LEVEL_PANEL_ID, action, state.tab, ...args, ownerId);
}

function tabRow(state: LevelPanelState, ownerId: string): ContainerPart {
	return row(
		...LEVEL_TABS.map((tab) =>
			button({
				id: customId(LEVEL_PANEL_ID, "tab", tab, ownerId),
				label: TAB_LABELS[tab],
				style: tab === state.tab ? ButtonStyle.Primary : ButtonStyle.Secondary,
				disabled: tab === state.tab,
			}),
		),
	);
}

function heading(state: LevelPanelState): string {
	const status = state.config.enabled ? "🟢 On" : "🔴 Off";
	return `##  ⁇  التسعير ${TAB_LABELS[state.tab]}
-# ${status} · ${state.config.boosts.length} - تعزيز الرتب ${state.config.rewards.length} المكافآت`;
}

function overview(state: LevelPanelState, ownerId: string): ContainerPart[] {
	const { config } = state;
	const where = config.levelUpChannelId === null ? "wherever they were talking" : `<#${config.levelUpChannelId}>`;

	return [
		text(
			config.enabled
				? `الأعضاء يكتسبون XP من أجل التحدث.
يتم الإعلان عن رفع مستويات **${config.announce ? `in ${where}` : "nowhere — announcements are off"}**.`
				: "لا أحد يكسب \"إكس بي\".\n-# تشغيله في الأسفل، كل شيء آخر يمكن إعداد بعد ذلك.",
		),
		divider(),
		text("**قناة الإعلانات**\n- # تركها غير محددة للإجابة أينما كانوا يتحدثون."),
		row(
			channelSelect({
				id: control("channel", state, ownerId),
				placeholder: "أعلن عن رفع مستويات في..",
				disabled: !config.enabled || !config.announce,
				...(config.levelUpChannelId !== null ? { defaultChannelIds: [config.levelUpChannelId] } : {}),
			}),
		),
		row(
			button({
				id: control("toggle", state, ownerId),
				label: config.enabled ? "تعطيل" : "تفعيل",
				style: config.enabled ? ButtonStyle.Danger : ButtonStyle.Success,
			}),
			button({
				id: control("announce", state, ownerId),
				label: config.announce ? "مستويات الصمت" : "إعلان الترقيات",
				disabled: !config.enabled,
			}),
			button({
				id: control("here", state, ownerId),
				label: "أعلن في الدردشة",
				disabled: !config.enabled || !config.announce || config.levelUpChannelId === null,
			}),
			button({
				id: control("reset", state, ownerId),
				label: "إعادة تعيين كل شيء",
				style: ButtonStyle.Danger,
				disabled: !config.enabled && config.boosts.length === 0 && config.rewards.length === 0,
			}),
		),
	];
}

function boosts(state: LevelPanelState, ownerId: string): ContainerPart[] {
	const { config } = state;
	const parts: ContainerPart[] = [
		text(
			config.boosts.length === 0
				? `اختروا رتب يجب أن تكسب XP أسرع ${LEVEL_LIMITS.maxBoosts}.
-# العضو الذي لديه العديد من الرتب المثيرة يحصل على أفضل واحد، ليس كل منهم مضاعفة معا.`
				: "اضغط على المضاعف لتغييرها، و إلغاء اختيار الرتبة في القائمة لوقف تعزيزه.",
		),
	];

	if (config.boosts.length > 0) {
		parts.push(divider());
		for (const boost of config.boosts) {
			parts.push(
				sectionWithButton(
					`<@&${boost.roleId}> — **×${boost.multiplier}** XP`,
					button({
						id: control("cycle", state, ownerId, boost.roleId),
						label: `×${boost.multiplier}`,
						style: ButtonStyle.Primary,
					}),
				),
			);
		}
	}

	parts.push(
		divider(),
		text("**رتب مضاعفة الخبرة**\n-# ما يتم تذكره يكسب XP إضافية."),
		row(
			roleSelect({
				id: control("boost-roles", state, ownerId),
				placeholder: "أي دورات تستحق مكافأة XP..",
				minValues: 0,
				maxValues: LEVEL_LIMITS.maxBoosts,
				defaultRoleIds: config.boosts.map((boost) => boost.roleId),
			}),
		),
	);

	return parts;
}

function rewards(state: LevelPanelState, ownerId: string): ContainerPart[] {
	const { config } = state;
	const parts: ContainerPart[] = [
		text(
			config.rewards.length === 0
				? `تمنح دور عندما يصل شخص إلى مستوى ${LEVEL_LIMITS.maxRewards}.
-# اختر دوراً أدناه وسيسأل عن أي مستوى.`
				: config.stackRewards
					? "الأعضاء يحفظون كل مكافأة قد حصلوا عليها."
					: "الأعضاء يحفظون فقط أعلى مكافأة لهم؛ أقل من يتم أخذها مرة أخرى.",
		),
	];

	if (config.rewards.length > 0) {
		parts.push(divider());
		for (const reward of config.rewards) {
			parts.push(
				sectionWithButton(
					`**Level ${reward.level}** → <@&${reward.roleId}>`,
					button({
						id: control("unreward", state, ownerId, reward.level),
						label: "إزالة",
						style: ButtonStyle.Danger,
					}),
				),
			);
		}
	}

	parts.push(
		divider(),
		text("**إضافة مكافأة**\n-# اختر دور وسأسأل أي مستوى يستحق ذلك."),
		row(
			roleSelect({
				id: control("reward-role", state, ownerId),
				placeholder: "أعطني دوراً على مستوى معين..",
				disabled: config.rewards.length >= LEVEL_LIMITS.maxRewards,
			}),
		),
		row(
			button({
				id: control("stack", state, ownerId),
				label: config.stackRewards ? "إبقَ فقط أعلى" : "احتفظ بكل مكافأة",
				disabled: config.rewards.length === 0,
			}),
		),
	);

	return parts;
}

function ignores(state: LevelPanelState, ownerId: string): ContainerPart[] {
	const { config } = state;

	return [
		text(
			"القنوات والرتب التي لا تجني أي XP على الإطلاق.\n-# مفيد لقناة الرسائل المزعجة، قناة أوامر البوتات، أو دور غامض.",
		),
		divider(),
		text(
			config.ignoredChannelIds.length === 0
				? "**القنوات المستثناة**\n-# لا - كل قناة تكسب XP."
				: `**القنوات المستثناة**
${config.ignoredChannelIds.map((id) => `<#${id}>`).join(" ")}`,
		),
		row(
			channelSelect({
				id: control("ignore-channels", state, ownerId),
				placeholder: "القنوات التي لا تكسب أي XP..",
				minValues: 0,
				maxValues: LEVEL_LIMITS.maxIgnoredChannels,
				defaultChannelIds: config.ignoredChannelIds,
			}),
		),
		divider({ spacer: true }),
		text(
			config.ignoredRoleIds.length === 0
				? "**الرتب المستثناة**\n-# لا أحد - كل عضو يكسب XP."
				: `**الرتب المستثناة**
${config.ignoredRoleIds.map((id) => `<@&${id}>`).join(" ")}`,
		),
		row(
			roleSelect({
				id: control("ignore-roles", state, ownerId),
				placeholder: "الرتب التي لا تكسب أي XP..",
				minValues: 0,
				maxValues: LEVEL_LIMITS.maxIgnoredRoles,
				defaultRoleIds: config.ignoredRoleIds,
			}),
		),
	];
}

const TABS: Record<LevelTab, (state: LevelPanelState, ownerId: string) => ContainerPart[]> = {
	overview,
	boosts,
	rewards,
	ignores,
};

export function levelPanel(
	state: LevelPanelState,
	ownerId: string,
): ContainerMessage & { allowedMentions: { parse: [] } } {
	const parts: ContainerPart[] = [text(heading(state))];

	if (state.note !== undefined) parts.push(text(`-# ${state.note}`));
	parts.push(divider(), ...TABS[state.tab](state, ownerId), divider(), tabRow(state, ownerId));

	return withoutPings(containerMessage(container({ category: "levelling", parts })));
}
