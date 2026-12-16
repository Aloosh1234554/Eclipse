import { existsSync, readFileSync } from "node:fs";
import { DISCORD_LOCALES, type TranslatedLanguage } from "@config/languages";
import { type Command, type CommandOption, stringKey, subcommandsOf } from "@core/command";
import { type ContextMenu, menuKey } from "@core/contextMenu";
import { assetPath } from "@core/paths";

/** What a command shows in Discord's menus, in the languages filed under `assets/locales/commands`. */

export interface CommandString {
	key: string;
	text: string;
}

/** Every description a command shows, under the key its translations are filed by; owner commands only owners see. */
export function commandStrings(command: Command): CommandString[] {
	if (command.ownerOnly === true) return [];
	const options = (sub: string | undefined, list: readonly CommandOption[] = []): CommandString[] =>
		list.map((option) => ({ key: stringKey(command.name, sub, option.name), text: option.description }));

	return [
		{ key: command.name, text: command.description },
		...options(undefined, command.options),
		...subcommandsOf(command).flatMap((sub) => [
			{ key: stringKey(command.name, sub.name), text: sub.description },
			...options(sub.name, sub.options),
		]),
	];
}

export function menuStrings(menu: ContextMenu): CommandString[] {
	return [{ key: menuKey(menu), text: menu.name }];
}

export type CommandTranslations = Partial<Record<TranslatedLanguage, Readonly<Record<string, string>>>>;

/** Discord's localisation map for one string, or undefined when nothing is translated. */
export type Localise = (key: string) => Record<string, string> | undefined;

export function readCommandTranslations(): CommandTranslations {
	const found: CommandTranslations = {};
	for (const language of Object.keys(DISCORD_LOCALES) as TranslatedLanguage[]) {
		const file = assetPath("locales", "commands", `${language}.json`);
		if (existsSync(file)) found[language] = JSON.parse(readFileSync(file, "utf8")) as Record<string, string>;
	}
	return found;
}

export function localiserFor(translations: CommandTranslations): Localise {
	return (key) => {
		const entries = (Object.keys(DISCORD_LOCALES) as TranslatedLanguage[]).flatMap((language) => {
			const text = translations[language]?.[key];
			return typeof text === "string" && text !== ""
				? DISCORD_LOCALES[language].map((locale): [string, string] => [locale, text])
				: [];
		});
		return entries.length === 0 ? undefined : Object.fromEntries<string>(entries);
	};
}

// Arabic shortcuts go through the existing prefix parser and command permission checks.
const ECLIPSE_ALIASES: Readonly<Record<string, string[]>> = {
	help: ["مساعدة", "اوامر", "أوامر"],
	ping: ["بنج", "سرعة"],
	rank: ["رتبتي", "مستواي"],
	balance: ["رصيدي"],
	daily: ["يومي"],
	play: ["شغل"],
	music: ["موسيقى"],
	"server-info": ["سيرفر"],
	"user-info": ["عضو"],
	avatar: ["صورة"],
	work: ["عمل"],
	shop: ["متجر"],
	inventory: ["حقيبتي"],
	poll: ["تصويت"],
	ticket: ["تذكرة"],
	giveaway: ["سحب"],
	welcome: ["ترحيب"],
	leaderboard: ["المتصدرون"],
	profile: ["ملفي"],
	afk: ["غياب"],
	warn: ["انذار"],
	clear: ["مسح"],
	ban: ["حظر"],
	kick: ["طرد"],
	mute: ["تقييد"],
	unmute: ["فك_التقييد"],
	lock: ["قفل"],
	unlock: ["فتح"],
	verify: ["تحقق"],
};

/** Use Arabic for the base payload without mutating the imported command definitions. */
export function eclipseCommand(command: Command, ar: Readonly<Record<string, string>>): Command {
	const describe = (key: string, original: string): string => ar[key] ?? original;
	const options = (list: CommandOption[], sub?: string): CommandOption[] =>
		list.map((option) => ({
			...option,
			description: describe(stringKey(command.name, sub, option.name), option.description),
		}));
	return {
		...command,
		description: describe(command.name, command.description),
		...(ECLIPSE_ALIASES[command.name] && {
			aliases: [...new Set([...(command.aliases ?? []), ...(ECLIPSE_ALIASES[command.name] ?? [])])],
		}),
		...(command.options && { options: options(command.options) }),
		...(command.subcommands && {
			subcommands: command.subcommands.map((sub) => ({
				...sub,
				description: describe(stringKey(command.name, sub.name), sub.description),
				...(sub.options && { options: options(sub.options, sub.name) }),
			})),
		}),
	};
}
