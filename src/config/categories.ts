/** One colour each, and no two the same: the stripe down an embed is how a reader tells them apart. */
export const CATEGORIES = {
	community: { label: "المجتمع", emoji: "👥", colour: "Green" },
	economy: { label: "الاقتصاد", emoji: "💰", colour: "Gold" },
	casino: { label: "ألعاب الحظ", emoji: "🎰", colour: "DarkGreen" },
	fun: { label: "الترفيه", emoji: "🎮", colour: "Yellow" },
	games: { label: "الألعاب", emoji: "🎯", colour: "Orange" },
	info: { label: "المعلومات", emoji: "📚", colour: "#8355DE" },
	levelling: { label: "المستويات", emoji: "📈", colour: "Fuchsia" },
	moderation: { label: "الإشراف", emoji: "🛡️", colour: "DarkRed" },
	music: { label: "الموسيقى", emoji: "🎵", colour: "LuminousVividPink" },
	settings: { label: "الإعدادات", emoji: "⚙️", colour: "Blue" },
	tickets: { label: "الدعم", emoji: "🎫", colour: "DarkAqua" },
	giveaway: { label: "السحوبات", emoji: "🎁", colour: "Aqua" },
	developer: { label: "الملاحظات", emoji: "💬", colour: "Purple" },
	owner: { label: "المالك", emoji: "👑", colour: "DarkGrey" },
} as const;

export type Category = keyof typeof CATEGORIES;

export const ALL_CATEGORIES = Object.keys(CATEGORIES) as Category[];

export const HIDDEN_CATEGORIES: Category[] = ["owner"];

export function isCategory(value: string): value is Category {
	return Object.hasOwn(CATEGORIES, value);
}

export function categoryLabel(category: Category): string {
	return CATEGORIES[category].label;
}

export function categoryEmoji(category: Category): string {
	return CATEGORIES[category].emoji;
}
