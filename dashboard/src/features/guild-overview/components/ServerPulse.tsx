import { type GuildOverview } from "@testify/shared";
import {
	Bell,
	CircleHelp,
	ShieldCheck,
	UsersRound,
	Hash,
	Layers3,
	ChevronLeft,
	Sparkles,
	Settings2,
} from "lucide-react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { Activity, Bars, Ring } from "@/components/eclipse/Activity";
import { Avatar } from "@/components/primitives";
import { featureLook } from "@/config/features";
import { useMe } from "@/features/auth/useMe";
import { useInsights } from "@/features/insights/useInsights";
import { currentData } from "@/lib/queries";

export function ServerPulse({ guild }: { guild: GuildOverview }): React.JSX.Element {
	const { t, i18n } = useTranslation();
	const ar = i18n.resolvedLanguage === "ar";
	const user = useMe().data?.user;
	const insights = useInsights(guild.id, 7);
	const report = currentData(insights);
	const items = guild.features.filter((f) => f.enabled).length;
	const protection = [
		["raid-protection", ar ? "مكافحة الرايد" : "Anti-Raid"],
		["verification", ar ? "التحقق من الأعضاء" : "Verification"],
		["anti-link", ar ? "فلترة الروابط" : "Link filter"],
		["audit-logging", ar ? "سجل الأحداث" : "Event log"],
	] as const;
	const available = protection.flatMap(([key, label]) => {
		const row = guild.features.find((f) => f.key === key);
		return row ? [{ ...row, name: label }] : [];
	});
	const active = available.filter((r) => r.enabled).length;
	const stats = [
		{ key: "members", label: t("overview.members"), value: guild.memberCount, icon: UsersRound, route: "members" },
		{ key: "channels", label: t("overview.channels"), value: guild.channelCount, icon: Hash, route: "channels" },
		{ key: "roles", label: t("overview.roles"), value: guild.roleCount, icon: Layers3, route: "roles" },
		{ key: "features", label: t("overview.featuresOn"), value: items, icon: Sparkles, route: "" },
	];
	return (
		<>
			<div className="ec-dash-head">
				<div>
					<span>{t("nav.overview")}</span>
					<h1 dir="auto">{guild.name}</h1>
				</div>
				<div className="ec-head-links">
					<Link aria-label={t("nav.help")} title={t("nav.help")} to="/help">
						<CircleHelp size={19} />
					</Link>
					<Link aria-label={t("nav.notifications")} title={t("nav.notifications")} to="/notifications">
						<Bell size={19} />
					</Link>
					<Link aria-label={t("nav.appearance")} title={t("nav.appearance")} to="/appearance">
						<Settings2 size={19} />
					</Link>
					{user && (
						<Link to="/account" aria-label={t("nav.account")}>
							<Avatar name={user.username} url={user.avatarUrl} size={34} seed={user.id} />
						</Link>
					)}
				</div>
			</div>
			<section className="ec-live-cards" aria-label={t("overview.glance")}>
				{stats.map(({ key, label, value, icon: Icon, route }) => {
					const body = (
						<>
							<span>
								<Icon aria-hidden="true" size={17} />
								{label}
							</span>
							<div>
								<b dir="ltr">{value.toLocaleString(i18n.resolvedLanguage)}</b>
								{key === "features" ? (
									<Ring value={(100 * items) / Math.max(1, guild.features.length)} />
								) : key === "members" && report ? (
									<span title={ar ? "الانضمامات خلال أسبوع" : "Weekly joins"}>
										<Bars data={report.daily.map((d) => d.joins)} />
									</span>
								) : (
									<ChevronLeft className="ec-go" size={18} aria-hidden="true" />
								)}
							</div>
						</>
					);
					return route ? (
						<Link key={key} className="ec-stat ec-surface" to={`/guilds/${guild.id}/${route}`}>
							{body}
						</Link>
					) : (
						<a className="ec-stat ec-surface" key={key} href="#features-heading" title={t("overview.featuresHint")}>
							{body}
						</a>
					);
				})}
			</section>
			<div className={available.length ? "ec-live-grid" : undefined}>
				<Activity key={guild.id} days={report?.daily ?? []} loading={insights.isPending} failed={insights.isError} />
				{available.length > 0 && (
					<section className="ec-live-security ec-surface">
						<div>
							<h2>
								<ShieldCheck aria-hidden="true" size={19} />
								{ar ? "حالة الحماية" : "Protection"}
							</h2>
							<small dir="ltr">
								{active} / {available.length}
							</small>
						</div>
						<div className="ec-segments" aria-hidden="true">
							{available.map((f, i) => (
								<i key={f.key} data-on={i < active} />
							))}
						</div>
						{available.map((f) => {
							const { icon: Icon, path } = featureLook(f.key);
							return (
								<Link key={f.key} to={path?.(guild.id) ?? `/guilds/${guild.id}/settings`}>
									<Icon size={17} aria-hidden="true" />
									{f.name}
									<span data-on={f.enabled}>{f.enabled ? t("common.on") : t("common.off")}</span>
								</Link>
							);
						})}
					</section>
				)}
			</div>
		</>
	);
}
