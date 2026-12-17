import ar from "@repo/assets/locales/commands/ar.json";
import de from "@repo/assets/locales/commands/de.json";
import en from "@repo/assets/locales/commands/en.json";
import es from "@repo/assets/locales/commands/es.json";
import fr from "@repo/assets/locales/commands/fr.json";
import it from "@repo/assets/locales/commands/it.json";
import ja from "@repo/assets/locales/commands/ja.json";
import nl from "@repo/assets/locales/commands/nl.json";
import ru from "@repo/assets/locales/commands/ru.json";
import { type CommandSummary } from "@testify/shared";
import data from "@/features/commands/examples.ar.json";
import { isLocale } from "@/i18n";
import labels from "@/i18n/locales/commandExamples.json";

type Texts = Readonly<Record<string, string>>;
const dictionaries: Record<string, Texts> = { ar, de, en, es, fr, it, ja, nl, ru };
export function exampleLanguage(language: string | undefined) {
	const locale = language !== undefined && isLocale(language) ? language : "en";
	const descriptions: Texts = dictionaries[locale] ?? en;
	return { labels: labels[locale], descriptions, arabic: locale === "ar" };
}

interface Illustration {
	category: string;
	tip: string;
	result: string;
	permissions?: string[];
	required?: string[];
	options?: Texts;
}
export type OwnerGuide = Readonly<
	Record<
		string,
		Pick<Illustration, "tip" | "result" | "options"> & {
			description: string;
			help?: Texts;
		}
	>
>;
const examples: Readonly<Record<string, Illustration>> = data;
export const guideKeys = Object.keys(ar).filter((key) => !key.startsWith("menu:") && !key.includes(" --"));
export function categoryOf(key: string): string {
	return examples[key]?.category ?? "info";
}

// The public catalogue contains no owner commands. A private command can only be
// illustrated from the summary already returned to its authorised viewer.
export function exampleFor(key: string, language: string | undefined, live?: CommandSummary, ownerGuide?: OwnerGuide) {
	const { descriptions, arabic, labels } = exampleLanguage(language);
	const entry = examples[key];
	const sub = live?.subcommands.find((s) => key === live.name + " " + s.name);
	const selected = sub ?? (key === live?.name ? live : undefined);
	const privateEntry = arabic && live?.ownerOnly && selected ? ownerGuide?.[key] : undefined;
	const illustration = privateEntry ?? entry;
	const description = privateEntry?.description ?? descriptions[key] ?? selected?.description ?? key;
	const options =
		selected && selected.options.length > 0
			? selected.options
			: Object.keys(entry?.options ?? {}).map((name) => ({
					name,
					description: name,
					required: entry?.required?.includes(name) ?? false,
				}));
	const fields = options.map(({ name, description: help, required }) => {
		const text = privateEntry?.help?.[name] ?? descriptions[`${key} --${name}`] ?? help;
		const sample = illustration?.options?.[name] ?? "";
		return { name, help: text, required, sample: arabic || !/[\u0600-\u06ff]/.test(sample) ? sample : "" };
	});
	return {
		key,
		description,
		fields,
		labels,
		arabic,
		category: live?.category ?? categoryOf(key),
		permissions: entry?.permissions ?? live?.permissions ?? [],
		result: arabic && illustration ? illustration.result : description,
		tip: arabic && illustration ? illustration.tip : description,
	};
}
export type Example = ReturnType<typeof exampleFor>;
