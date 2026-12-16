import ar from "@repo/assets/locales/commands/ar.json";
import de from "@repo/assets/locales/commands/de.json";
import en from "@repo/assets/locales/commands/en.json";
import es from "@repo/assets/locales/commands/es.json";
import fr from "@repo/assets/locales/commands/fr.json";
import it from "@repo/assets/locales/commands/it.json";
import ja from "@repo/assets/locales/commands/ja.json";
import nl from "@repo/assets/locales/commands/nl.json";
import ru from "@repo/assets/locales/commands/ru.json";
import { commandIsOff, DEFAULT_PREFIX, ECLIPSE_ALIASES } from "@testify/shared";
import { Search } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Card } from "@/components/primitives";
import { useFeaturesOff } from "@/features/site/useFeaturesOff";
import { useSite } from "@/features/site/useSite";
import { usePageTitle } from "@/hooks/usePageTitle";

const dictionaries: Record<string, Readonly<Record<string, string>>> = { ar, de, en, es, fr, it, ja, nl, ru };
const entries = Object.entries(ar).filter(([key]) => !key.startsWith("menu:") && !key.includes(" --"));

/** The public guide uses the same end-user command descriptions as Discord. */
export function EclipseGuide(): React.JSX.Element {
	const { t, i18n } = useTranslation();
	const [query, setQuery] = useState("");
	const off = useFeaturesOff();
	const prefix = useSite().data?.defaultPrefix ?? DEFAULT_PREFIX;
	usePageTitle(t("commands.title"));

	const descriptions: Readonly<Record<string, string>> = dictionaries[i18n.resolvedLanguage ?? "ar"] ?? ar;
	const needle = query.trim().toLowerCase().replace(/^\//, "");
	const commands = entries.flatMap(([key, arabic]) => {
		const [command = "", subcommand] = key.split(" ");
		if (commandIsOff(off, command, subcommand)) return [];
		const aliases = (ECLIPSE_ALIASES[key] ?? []).map((alias) => prefix + alias);
		const description = descriptions[key] ?? arabic;
		if (![key, arabic, description, ...aliases].some((term) => term.toLowerCase().includes(needle))) return [];
		return [{ key, description, aliases }];
	});

	return (
		<section className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-8 sm:px-6" aria-labelledby="guide-title">
			<header className="flex flex-col gap-3">
				<div className="flex items-center gap-3">
					<img src="/icon-192.png" width="50" height="50" alt="" />
					<div>
						<span className="text-accent text-xs font-bold tracking-widest" dir="ltr">
							ECLIPSE
						</span>
						<h1 className="font-display text-3xl font-bold" id="guide-title">
							{t("commands.title")}
						</h1>
					</div>
				</div>
				<p className="text-muted-foreground text-sm">{t("help.slashDetail")}</p>
				<div className="flex flex-wrap items-center gap-3">
					<label className="border-border bg-card rounded-field focus-within:ring-ring flex min-w-0 flex-1 items-center gap-3 border px-4 py-3 focus-within:ring-2">
						<Search className="text-muted-foreground shrink-0" size={18} aria-hidden="true" />
						<input
							type="search"
							autoComplete="off"
							aria-label={t("commands.search")}
							placeholder={t("commands.searchPlaceholder")}
							className="min-w-0 flex-1 bg-transparent outline-none"
							value={query}
							onChange={(e) => setQuery(e.currentTarget.value)}
						/>
					</label>
					<span role="status" className="text-muted-foreground text-sm">
						{t("commands.title")} · {commands.length}
					</span>
				</div>
			</header>
			{commands.length === 0 ? (
				<p className="text-muted-foreground">{t("commands.noMatchTitle")}</p>
			) : (
				<ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
					{commands.map(({ key, description, aliases }) => (
						<li key={key}>
							<Card className="flex h-full flex-col items-start gap-2">
								<code dir="ltr" className="text-accent font-bold">
									/{key}
								</code>
								<p className="text-foreground text-sm" dir="auto">
									{description}
								</p>
								{aliases.length > 0 && (
									<div className="mt-auto flex flex-wrap gap-2 pt-2">
										{aliases.map((alias) => (
											<code className="bg-muted rounded-chip px-2 py-1 text-xs" dir="ltr" key={alias}>
												{alias}
											</code>
										))}
									</div>
								)}
							</Card>
						</li>
					))}
				</ul>
			)}
		</section>
	);
}
