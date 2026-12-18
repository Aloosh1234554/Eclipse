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

import "./eclipseGuide.css";

const picks = ["rank", "profile", "help", "leaderboard", "user-info", "server-info", "ticket", "giveaway"];
const topics = [
	["featured", "الأبرز", "Featured"],
	["info", "عام", "General"],
	["levelling", "المستويات", "Levels"],
	["community", "المجتمع والفعاليات", "Community"],
	["moderation", "الإشراف والحماية", "Moderation"],
	["tickets", "التذاكر", "Tickets"],
	["settings", "الإعدادات", "Settings"],
	["extras", "الإضافات", "Extras"],
	["all", "الكل", "All"],
] as const;
function topicFor(key: string) {
	if (key === "leaderboard") return "levelling";
	const cat = categoryOf(key);
	if (cat === "developer") return "info";
	if (cat === "giveaway") return "community";
	return ["games", "music", "economy", "fun", "casino"].includes(cat) ? "extras" : cat;
}

/** The public guide uses the same end-user command descriptions as Discord. */
export function EclipseGuide(): React.JSX.Element {
	const { t, i18n } = useTranslation();
	const [query, setQuery] = useState("");
	const [topic, setTopic] = useState<string>("featured");
	const ar = i18n.resolvedLanguage === "ar";
	const off = useFeaturesOff();
	const prefix = useSite().data?.defaultPrefix ?? DEFAULT_PREFIX;
	usePageTitle(t("commands.title"));

	const { descriptions } = exampleLanguage(i18n.resolvedLanguage);
	const original = exampleLanguage("ar").descriptions;
	const needle = query.trim().toLowerCase().replace(/^\//, "");
	const matches = guideKeys.flatMap((key) => {
		const arabic = original[key] ?? key;
		const [command = "", subcommand] = key.split(" ");
		if (commandIsOff(off, command, subcommand)) return [];
		const aliases = (ECLIPSE_ALIASES[key] ?? []).map((alias) => prefix + alias);
		const description = descriptions[key] ?? arabic;
		if (![key, arabic, description, ...aliases].some((term) => term.toLowerCase().includes(needle))) return [];
		return [{ key, description, aliases, command, subcommand }];
	});

	const commands = matches.filter((item) => {
		if (!needle && item.subcommand) return false;
		if (topic === "featured") return !!needle || picks.includes(item.key);
		return topic === "all" || topicFor(item.command) === topic;
	});
	if (!needle && topic === "featured") commands.sort((a, b) => picks.indexOf(a.key) - picks.indexOf(b.key));
	const active = needle && topic === "featured" ? "all" : topic;
	return (
		<section className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-4 py-8 sm:px-6" aria-labelledby="guide-title">
			<header className="eclipse-guide-hero" dir={ar ? "rtl" : "ltr"}>
				<div className="guide-intro">
					<span className="guide-brand" dir="ltr">
						<img src="/icon-192.png" alt="" /> ECLIPSE
					</span>
					<h1 id="guide-title">{t("commands.title")}</h1>
					<p>{ar ? "اختَر أمراً لتشوف صورته وطريقة استخدامه." : "Open a command for an illustrated example."}</p>
				</div>
			</header>
			<div className="guide-toolbar">
				<label>
					<Search size={20} aria-hidden="true" />
					<input
						type="search"
						dir={query ? "auto" : ar ? "rtl" : "ltr"}
						autoComplete="off"
						aria-label={t("commands.search")}
						placeholder={ar ? "ابحث باسم الأمر أو الاختصار أو الوصف…" : t("commands.searchPlaceholder")}
						value={query}
						onChange={(e) => {
							setQuery(e.currentTarget.value);
							if (e.currentTarget.value) setTopic("featured");
						}}
					/>
				</label>
				<span role="status">
					{ar ? (needle ? "نتائج البحث" : "أوامر رئيسية") : t("commands.title")} · {commands.length}
				</span>
			</div>
			<div className="guide-tabs" role="group" aria-label={t("commands.filterByCategory")}>
				{topics.map(([id, arabic, en]) => (
					<button
						key={id}
						type="button"
						aria-pressed={active === id}
						onClick={() => {
							if (id === "featured") setQuery("");
							setTopic(id);
						}}
					>
						{ar ? arabic : en}
					</button>
				))}
			</div>
			{commands.length === 0 ? (
				<p className="text-muted-foreground">{t("commands.noMatchTitle")}</p>
			) : (
				<ul className="v2-guide-list grid gap-3 sm:grid-cols-2">
					{commands.map(({ key, description, aliases }) => {
						const { icon: Icon, tint } = featureLook(categoryOf(key));
						return (
							<li key={key}>
								<Card className="guide-card flex h-full flex-col gap-2 !p-4">
									<div className="flex items-center gap-3">
										<span
											className={`bg-accent-wash flex size-9 shrink-0 items-center justify-center rounded-xl ${tint}`}
										>
											<Icon size={18} aria-hidden="true" />
										</span>
										<code dir="ltr" className="text-foreground min-w-0 text-lg font-bold break-words">
											/{key}
										</code>
									</div>
									<p className="text-muted-foreground text-sm" dir="auto">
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
