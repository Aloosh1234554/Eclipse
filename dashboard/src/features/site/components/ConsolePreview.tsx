import {
	Activity as Pulse,
	LayoutGrid,
	ShieldCheck,
	UserCheck,
	BadgeCheck,
	ScrollText,
	ChevronDown,
	Bell,
	CircleHelp,
	Sparkles,
	ListChecks,
} from "lucide-react";
import { useTranslation } from "react-i18next";
import { Activity, Bars, Ring } from "@/components/eclipse/Activity";
import { Orbit } from "@/components/eclipse/Orbit";

// Public illustration only. The server view receives the signed-in guild's actual Insights data.
const series = [
	24, 34, 29, 41, 33, 35, 46, 57, 54, 66, 89, 80, 81, 70, 60, 58, 69, 93, 103, 121, 95, 101, 87, 77, 73, 62, 52, 55, 71,
	65, 82, 91, 101, 130, 109, 105, 82, 91, 71, 60, 71, 76, 95,
];
const sample = series.map((n, i) => ({
	day: `2026-03-0${1 + Math.floor(i / 7)}`,
	messages: n,
	joins: Math.round(n / 4 + 7 * Math.cos(i / 1.6)),
}));
export function ConsolePreview(): React.JSX.Element {
	const { t, i18n } = useTranslation();
	const ar = i18n.resolvedLanguage === "ar";
	const example = ar ? "معاينة توضيحية" : "Example preview";
	return (
		<div className="ec-glass">
			<section aria-label={example} className="ec-demo">
				<div className="ec-demo-rail">
					<div className="ec-logo" dir="ltr">
						<Orbit />
						Eclipse
					</div>
					<div className="ec-demo-server">
						<span>
							<Sparkles size={19} />
						</span>
						<div dir="ltr">
							Eclipse HQ<small>{ar ? "١٬٢٨٠ عضوًا" : "1,280 members"}</small>
						</div>
						<ChevronDown size={15} />
					</div>
					<span className="ec-active">
						<LayoutGrid />
						{t("nav.overview")}
					</span>
					<span>
						<ScrollText />
						{t("nav.auditLog")}
					</span>
					<small>{ar ? "الحماية" : "Protection"}</small>
					<span>
						<ShieldCheck />
						{ar ? "مكافحة الرايد" : "Anti-Raid"}
					</span>
					<span>
						<UserCheck />
						{ar ? "التحقق من الأعضاء" : "Verification"}
					</span>
					<span>
						<BadgeCheck />
						{t("nav.automod")}
					</span>
				</div>
				<div className="ec-demo-main">
					<div className="ec-demo-top">
						<b>{t("nav.overview")}</b>
						<span>{example}</span>
						<span className="ec-demo-icons">
							<CircleHelp />
							<Bell />
							<i>A</i>
						</span>
					</div>
					<div className="ec-demo-cards">
						<div className="ec-surface">
							<span>
								<ShieldCheck />
								{ar ? "تغطية الحماية" : "Protection coverage"}
							</span>
							<div>
								<b dir="ltr">
									75<small>%</small>
								</b>
								<Ring value={75} />
							</div>
						</div>
						<div className="ec-surface">
							<span>
								<Pulse />
								{ar ? "انضمامات الأسبوع" : "Weekly joins"}
							</span>
							<div>
								<b>124</b>
								<Bars data={[8, 13, 11, 12, 20, 16, 14, 22, 26, 15, 18, 23, 19, 29, 27, 34]} />
							</div>
						</div>
						<div className="ec-surface">
							<span>
								<ListChecks />
								{ar ? "تقدّم الإعداد" : "Setup progress"}
							</span>
							<div>
								<b dir="ltr">
									2 <small>/ 3</small>
								</b>
								<span className="ec-steps">
									<i />
									<i />
									<i />
								</span>
							</div>
						</div>
					</div>
					<Activity days={sample} demo />
				</div>
			</section>
		</div>
	);
}
