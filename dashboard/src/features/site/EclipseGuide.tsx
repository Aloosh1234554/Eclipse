import { commandIsOff, DEFAULT_PREFIX, ECLIPSE_ALIASES } from "@testify/shared";
import { Search, ArrowUpRight } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Card } from "@/components/primitives";
import { featureLook } from "@/config/features";
import { CommandExample } from "@/features/commands/components/CommandExample";
import { categoryOf, exampleLanguage, guideKeys } from "@/features/commands/example";
import { useFeaturesOff } from "@/features/site/useFeaturesOff";
import { useSite } from "@/features/site/useSite";
import { usePageTitle } from "@/hooks/usePageTitle";

/** The public guide uses the same end-user command descriptions as Discord. */
export function EclipseGuide(): React.JSX.Element {
	const { t, i18n } = useTranslation();
	const [query, setQuery] = useState("");
	const off = useFeaturesOff();
	const prefix = useSite().data?.defaultPrefix ?? DEFAULT_PREFIX;
	usePageTitle(t("commands.title"));

	const { descriptions } = exampleLanguage(i18n.resolvedLanguage);
	const original = exampleLanguage("ar").descriptions;
	const needle = query.trim().toLowerCase().replace(/^\//, "");
	const commands = guideKeys.flatMap((key) => {
		const arabic = original[key] ?? key;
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
					{commands.map(({ key, description, aliases }) => {
						const { icon: Icon, tint } = featureLook(categoryOf(key));
						return (
							<li key={key}>
								<Card className="guide-card flex h-full flex-col gap-3 !p-5">
									<div className="flex items-center gap-3">
										<span
											className={`bg-accent-wash flex size-9 shrink-0 items-center justify-center rounded-xl ${tint}`}
										>
											<Icon size={18} aria-hidden="true" />
										</span>
										<code dir="ltr" className="text-accent min-w-0 font-bold break-words">
											/{key}
										</code>
									</div>
									<p className="text-foreground text-sm" dir="auto">
										{description}
									</p>
									{aliases.length > 0 && (
										<div className="flex flex-wrap gap-2">
											{aliases.map((alias) => (
												<code className="bg-muted rounded-chip px-2 py-1 text-xs" dir="ltr" key={alias}>
													{alias}
												</code>
											))}
										</div>
									)}
									<div className="border-border mt-auto flex items-center justify-between border-t pt-1.5">
										<CommandExample name={key} prefix={prefix} coverCard />
										<ArrowUpRight
											size={16}
											aria-hidden="true"
											className="text-muted-foreground pointer-events-none rtl:-scale-x-100"
										/>
									</div>
								</Card>
							</li>
						);
					})}
				</ul>
			)}
		</section>
	);
}
