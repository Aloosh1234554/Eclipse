import ar from "@repo/assets/locales/commands/ar.json";
import en from "@repo/assets/locales/commands/en.json";
import { commandIsOff, DEFAULT_PREFIX, inviteUrl } from "@testify/shared";
import { useMemo } from "react";
import { Trans, useTranslation } from "react-i18next";
import { Link, useLocation } from "react-router";
import { Button, Card, CARD_HEADING, SectionHeading, Skeleton } from "@/components/primitives";
import { featureLook } from "@/config/features";
import { useBot } from "@/features/auth/useBot";
import { useMe } from "@/features/auth/useMe";
import { Composer } from "@/features/site/components/Composer";
import { FEATURES } from "@/features/site/landing.content";
import { useFeaturesOff } from "@/features/site/useFeaturesOff";
import { useSite } from "@/features/site/useSite";
import { usePageTitle } from "@/hooks/usePageTitle";
import { rememberedBotName } from "@/lib/brand";
import { cn } from "@/lib/cn";
import { hardRedirect } from "@/lib/redirect";

const SECONDARY = cn(
	"bg-muted text-foreground hover:bg-muted/70 border-border rounded-card inline-flex min-h-11 items-center",
	"justify-center gap-2 border px-4 py-2 text-sm font-medium transition-colors duration-150",
	"focus-visible:outline-ring focus-visible:outline-2 focus-visible:outline-offset-2",
);
const PRIMARY_LINK = cn(
	"bg-primary text-primary-foreground hover:bg-primary/90 rounded-card inline-flex min-h-11 items-center",
	"justify-center gap-2 px-4 py-2 text-sm font-medium transition-colors duration-150",
	"focus-visible:outline-ring focus-visible:outline-2 focus-visible:outline-offset-2",
);
const SECTION_TITLE = "font-display text-2xl leading-tight font-bold tracking-tight";

export function LandingPage(): React.JSX.Element {
	const { t, i18n } = useTranslation();
	usePageTitle(t("landing.pageTitle"));
	const site = useSite();
	const bot = useBot();
	const featuresOff = useFeaturesOff();
	const palette = useMemo(
		() =>
			Object.entries(ar)
				.filter(([name]) => !name.includes(" ") && !commandIsOff(featuresOff, name))
				.map(([name, description]) => ({
					name,
					description:
						i18n.resolvedLanguage === "ar" ? description : ((en as Record<string, string>)[name] ?? description),
				})),
		[featuresOff, i18n.resolvedLanguage],
	);
	const features = FEATURES.filter((card) => card.feature === undefined || !featuresOff.has(card.feature));
	const name = bot.data?.name ?? rememberedBotName() ?? "";
	const invite = bot.data === undefined ? null : inviteUrl(bot.data.id);
	const state: unknown = useLocation().state;
	const erased = typeof state === "object" && state !== null && "erased" in state && state.erased === true;

	return (
		<div className="mx-auto flex w-full max-w-6xl flex-col px-4 sm:px-6">
			<section
				aria-labelledby="landing-title"
				className="grid items-center gap-6 py-10 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)] lg:py-20 [&>*]:min-w-0"
			>
				<div className="flex flex-col gap-6">
					{erased && (
						<p role="status" className="bg-card border-border rounded-card border px-4 py-3 text-sm">
							{t("account.erased")}
						</p>
					)}
					<div className="eclipse-lockup">
						<img src="/icon-192.png" width="58" height="58" alt="" />
						<div>
							<strong dir="ltr">ECLIPSE</strong>
							<SectionHeading>{t("landing.eyebrow")}</SectionHeading>
						</div>
					</div>
					<h1
						id="landing-title"
						className="font-display text-4xl leading-[1.05] font-bold tracking-tight text-balance sm:text-5xl lg:text-6xl"
					>
						{t("landing.title")}
					</h1>
					<p className="text-muted-foreground max-w-xl text-lg text-pretty">{t("landing.lede")}</p>

					{site.isPending ? (
						<Skeleton className="h-11 w-48" />
					) : site.data?.dashboard === true ? (
						<SignedInAware invite={invite} name={name} />
					) : (
						<div className="flex flex-wrap gap-3">
							{invite !== null && (
								<a href={invite} className={PRIMARY_LINK}>
									{t("landing.invite")}
								</a>
							)}
							<Link to="/docs" className={SECONDARY}>
								{t("commands.title")}
							</Link>
						</div>
					)}
				</div>

				<Composer palette={palette} featuresOff={featuresOff} prefix={site.data?.defaultPrefix ?? DEFAULT_PREFIX} />
			</section>

			<section aria-labelledby="landing-features" className="flex flex-col gap-6 py-10">
				<h2 id="landing-features" className={SECTION_TITLE}>
					{t("landing.featuresTitle")}
				</h2>
				<ul className="grid auto-rows-fr gap-4 sm:grid-cols-2 lg:grid-cols-3 [&>li]:min-w-0">
					{features.map((feature) => {
						const look = featureLook(feature.look);
						const Icon = look.icon;
						return (
							<li key={feature.look}>
								<Card className="flex h-full flex-col gap-3">
									<span className="rounded-field bg-muted flex size-10 items-center justify-center">
										<Icon size={20} aria-hidden="true" className={look.tint} />
									</span>
									<h3 className={CARD_HEADING}>{t(feature.titleKey)}</h3>
									<p className="text-muted-foreground text-sm">{t(feature.bodyKey)}</p>
								</Card>
							</li>
						);
					})}
				</ul>
			</section>

			<section className="border-border flex flex-wrap items-center justify-between gap-5 border-t pt-10">
				<div className="flex flex-col gap-2">
					<h2 className={SECTION_TITLE}>{t("help.commandsTitle")}</h2>
					<div className="flex flex-wrap gap-2" dir="ltr">
						{["/help", `${site.data?.defaultPrefix ?? DEFAULT_PREFIX}مساعدة`, "/server-info"].map((example) => (
							<code key={example} className="bg-muted text-foreground rounded-chip px-3 py-1.5 text-sm">
								{example}
							</code>
						))}
					</div>
				</div>
				<Link to="/docs" className={PRIMARY_LINK}>
					{t("help.browseCommands")}
				</Link>
			</section>
		</div>
	);
}

function SignedInAware({ invite, name }: { invite: string | null; name: string }): React.JSX.Element {
	const { t } = useTranslation();
	const me = useMe();
	const signedIn = me.data !== null && me.data !== undefined;

	return (
		<div className="flex flex-col gap-3">
			<div className="flex flex-wrap gap-3">
				{/* Until the session answers neither button is right, so the place is held rather than guessed. */}
				{me.isPending ? (
					<Skeleton className="h-11 w-48" />
				) : signedIn ? (
					<Link to="/guilds" className={PRIMARY_LINK}>
						{t("site.openDashboard")}
					</Link>
				) : (
					<Button
						onClick={() => {
							hardRedirect(`/api/auth/login?returnTo=${encodeURIComponent("/guilds")}`);
						}}
					>
						{t("auth.signInWith")}
					</Button>
				)}
				{invite !== null && (
					<a href={invite} className={SECONDARY}>
						{t("landing.invite")}
					</a>
				)}
			</div>
			{!me.isPending && !signedIn && (
				<p className="text-muted-foreground text-xs">
					<Trans
						i18nKey="auth.agree"
						values={{ name }}
						components={{
							terms: <Link to="/terms" className="hover:text-foreground underline" />,
							privacy: <Link to="/privacy" className="hover:text-foreground underline" />,
						}}
					/>
				</p>
			)}
		</div>
	);
}
