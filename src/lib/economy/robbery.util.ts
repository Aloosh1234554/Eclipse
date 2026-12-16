import { randomInt } from "node:crypto";
import { ECONOMY } from "@config/constants";

/** How a robbery goes, as pure rules: which scene plays, what it says and how much money moves. */

type Roll = (max: number) => number;

type RobberyScene = "pickpocket" | "clean" | "jackpot" | "scraps" | "caught" | "fought" | "dog" | "slipped" | "dropped";

export interface SceneRule {
	scene: RobberyScene;
	success: boolean;
	/** Out of 100; the successes add up to `ECONOMY.robSuccessChance`. */
	weight: number;
	/** A success takes this share of the target's wallet, from the first figure to the second. */
	take?: readonly [number, number];
	/** A failure costs this share of the robber's own wallet. */
	fine?: number;
	/** Whether a fine goes to the person they tried to rob, rather than vanishing. */
	toTarget?: boolean;
	/** `{target}` and `{amount}` are filled in. */
	lines: readonly string[];
}

export const ROBBERY_SCENES: readonly SceneRule[] = [
	{
		scene: "pickpocket",
		success: true,
		weight: 18,
		take: [0.05, 0.15],
		lines: [
			"لقد تمزقت الماضي {target} في الحشد وذهب بعيدا **{amount}** أغنى.",
			"-إدخال سريع {target}جيبها، و **{amount}** هو لك.",
			"{target} لم تشعر بأي شيء لقد رفعت **{amount}**.",
		],
	},
	{
		scene: "clean",
		success: true,
		weight: 16,
		take: [0.15, 0.3],
		lines: [
			"عمل نظيف لقد هربت من {target} مع **{amount}**.",
			"أنتظرت {target} أن ننظر بعيداً ونأخذ **{amount}**.",
			"دخول و خروج قبل {target} لاحظت. **{amount}** سرقت.",
		],
	},
	{
		scene: "jackpot",
		success: true,
		weight: 4,
		take: [0.3, 0.45],
		lines: [
			"الـ (جاكبو) {target} كان يحمل محفظة سمينة، **{amount}** جزء منه لك الآن.",
			"{target} تركوا محفظتهم مفتوحة جداً **{amount}**.",
		],
	},
	{
		scene: "scraps",
		success: true,
		weight: 2,
		take: [0.01, 0.05],
		lines: [
			"لقد هربت، ولكن فقط مع **{amount}** من {target}-هذا مبلغ ضائع.",
			"{target} لقد رآك في اللحظة الأخيرة **{amount}**.",
		],
	},
	{
		scene: "caught",
		success: false,
		weight: 20,
		fine: ECONOMY.robFinePercent,
		lines: [
			"الشرطة أمسكت بك وأنت تمر {target}لقد تم غرامتك **{amount}**.",
			"{target} طلبوا المساعدة و حارس أمسك بك **{amount}** في الغرامة.",
			"تم القبض عليه على الكاميرا في السطو {target}الغرامة هي **{amount}**.",
		],
	},
	{
		scene: "fought",
		success: false,
		weight: 12,
		fine: 0.1,
		toTarget: true,
		lines: [
			"{target} لقد قاومت وخذت **{amount}** -أخرج منك بدلاً من ذلك.",
			"لقد اخترت الهدف الخطأ. {target} لقد حولت الطاولات وسرقتك **{amount}**.",
		],
	},
	{
		scene: "dog",
		success: false,
		weight: 8,
		fine: 0.08,
		lines: [
			"{target}كلب الحراس مطاردك في الشارع **{amount}**.",
			"كلب لم ترى قادما عضك بينما كنت ذاهبا {target}الطبيب أجر التهمة **{amount}**.",
		],
	},
	{
		scene: "slipped",
		success: false,
		weight: 12,
		lines: [
			"لقد تعثرت على قدميك {target} لقد رحلت، لم تحصل على شيء، ولكنك لم تفقد شيئاً أيضاً.",
			"{target} عبر الطريق قبل أن تتمكن من الاقتراب هذه المرة بيد فارغة.",
			"لقد فقدت جريبتك في اللحظة الأخيرة و غادرت {target} وحدها.",
		],
	},
	{
		scene: "dropped",
		success: false,
		weight: 8,
		lines: [
			"لقد أمسكت {target}محفظته ثم أسقطها و هرب.",
			"{target}محفظته كانت فارغة، إضافة إلى الإيصالات، فأركتها.",
		],
	},
];

interface RobberyPlan {
	rule: SceneRule;
	/** What was taken on a success, or lost on a failure; zero when nothing moved. */
	amount: number;
	/** The scene's line, with `{target}` and `{amount}` left for the caller to fill in. */
	line: string;
}

function pickScene(roll: Roll = randomInt): SceneRule {
	const total = ROBBERY_SCENES.reduce((sum, rule) => sum + rule.weight, 0);
	let point = roll(total);

	for (const rule of ROBBERY_SCENES) {
		if (point < rule.weight) return rule;
		point -= rule.weight;
	}
	return ROBBERY_SCENES[0]!;
}

/** Decides the robbery; the caller moves the money and fills in `{target}` and `{amount}`. */
export function planRobbery(wallets: { robber: number; target: number }, roll: Roll = randomInt): RobberyPlan {
	const rule = pickScene(roll);
	const line = rule.lines[roll(rule.lines.length)]!;

	if (rule.take !== undefined) {
		const [low, high] = rule.take;
		const least = Math.max(1, Math.floor(wallets.target * low));
		const most = Math.max(least, Math.floor(wallets.target * high));
		return { rule, amount: least + roll(most - least + 1), line };
	}

	return { rule, amount: Math.floor(wallets.robber * (rule.fine ?? 0)), line };
}
