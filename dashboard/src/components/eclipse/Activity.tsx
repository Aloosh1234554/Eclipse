import { type InsightDay } from "@testify/shared";
import { Activity as Pulse, MessageCircle, UsersRound } from "lucide-react";
import { useId, useState } from "react";
import { useTranslation } from "react-i18next";

interface Point {
	day: string;
	messages: number;
	joins: number;
}

function curve(values: readonly number[]): string {
	const max = Math.max(1, ...values);
	const x = (i: number) => (i * 800) / Math.max(1, values.length - 1);
	const y = (n: number) => 147 - (132 * n) / max;
	return values
		.map((n, i) => {
			if (i === 0) return `M0 ${y(n)}`;
			const middle = (x(i - 1) + x(i)) / 2;
			return `C ${middle} ${y(values[i - 1] ?? 0)} ${middle} ${y(n)} ${x(i)} ${y(n)}`;
		})
		.join(" ");
}
export function Activity({
	days,
	demo = false,
	loading = false,
	failed = false,
}: {
	days: readonly (Point | InsightDay)[];
	demo?: boolean;
	loading?: boolean;
	failed?: boolean;
}): React.JSX.Element {
	const { i18n } = useTranslation();
	const ar = i18n.resolvedLanguage === "ar";
	const id = "ec" + useId().replaceAll(":", "");
	const [metric, setMetric] = useState<"messages" | "joins">("messages");
	const [point, select] = useState<number | null>(null);
	const values = days.map((day) => day[metric]);
	const total = values.reduce((a, b) => a + b, 0);
	const max = Math.max(...values, 1);
	const line = curve(values);
	const fmt = new Intl.DateTimeFormat(i18n.resolvedLanguage, { weekday: "short", timeZone: "UTC" });
	const full = new Intl.DateTimeFormat(i18n.resolvedLanguage, { month: "short", day: "numeric", timeZone: "UTC" });
	const msgs = ar ? "الرسائل" : "Messages",
		joined = ar ? "الانضمامات" : "Joins";
	const heading = ar ? "نشاط السيرفر" : "Server activity";
	return (
		<section className="ec-chart ec-surface" aria-label={heading}>
			<div className="ec-chart-head">
				<div>
					<strong>
						<Pulse size={17} aria-hidden="true" />
						{heading}
					</strong>
					<span>{ar ? "آخر 7 أيام" : "Last 7 days"}</span>
				</div>
				<div className="ec-tabs">
					{(
						[
							["messages", msgs, MessageCircle],
							["joins", joined, UsersRound],
						] as const
					).map(([key, title, Icon]) => (
						<button
							type="button"
							key={key}
							onClick={() => {
								setMetric(key);
								select(null);
							}}
							aria-pressed={key === metric}
						>
							<Icon aria-hidden="true" size={14} />
							{title}
						</button>
					))}
				</div>
			</div>
			{values.length === 0 ? (
				<div className="ec-empty" role="status">
					{loading
						? ar
							? "جارٍ تحميل النشاط…"
							: "Loading activity…"
						: failed
							? ar
								? "تعذّر تحميل بيانات النشاط"
								: "Activity unavailable"
							: ar
								? "لا توجد بيانات لهذا الأسبوع"
								: "No activity data this week"}
				</div>
			) : (
				<>
					<div dir="ltr" className="ec-plot">
						<svg viewBox="0 0 800 154" preserveAspectRatio="none" aria-hidden="true">
							<defs>
								<linearGradient id={id} x1="0" x2="0" y1="0" y2="1">
									<stop offset="0%" stopColor="currentColor" stopOpacity=".31" />
									<stop offset="100%" stopColor="currentColor" stopOpacity="0" />
								</linearGradient>
							</defs>
							{[15, 48, 81, 114, 147].map((y) => (
								<path
									key={y}
									d={`M0 ${y}H800`}
									stroke="currentColor"
									strokeOpacity=".24"
									strokeDasharray="4 7"
									vectorEffect="non-scaling-stroke"
								/>
							))}
							<path d={`${line} L800 154H0Z`} fill={`url(#${id})`} />
							<path
								d={line}
								stroke="currentColor"
								strokeLinecap="round"
								fill="none"
								strokeWidth="2.5"
								vectorEffect="non-scaling-stroke"
							/>
						</svg>
						{days.map((d, i) => {
							const day = new Date(d.day + "T00:00:00Z");
							const label = demo ? fmt.format(day) : full.format(day);
							const value = values[i] ?? 0;
							const pos = (100 * i) / Math.max(1, days.length - 1);
							const active = i === point;
							const props = { style: { left: `${pos}%`, top: `${((147 - (132 * value) / max) * 100) / 154}%` } };
							if (demo && !active && i !== days.length - 1) return null;
							return demo ? (
								<span key={i} className="ec-dot" {...props} />
							) : (
								<button
									key={d.day}
									type="button"
									className="ec-dot"
									{...props}
									aria-label={`${label} · ${metric === "messages" ? msgs : joined} ${value}`}
									onPointerEnter={() => {
										select(i);
									}}
									onPointerLeave={() => {
										select(null);
									}}
									onFocus={() => {
										select(i);
									}}
									onBlur={() => {
										select(null);
									}}
									onClick={() => {
										select(i);
									}}
								>
									{active && (
										<span dir="auto" className={i === 0 ? "ec-start" : i === days.length - 1 ? "ec-end" : undefined}>
											{label} · {value.toLocaleString(i18n.resolvedLanguage)}
										</span>
									)}
								</button>
							);
						})}
					</div>
					<div dir="ltr" className="ec-chart-labels">
						{days
							.filter((_, i) => !demo || i % 7 === 0)
							.map((d, i) => (
								<span key={i}>{fmt.format(new Date(d.day + "T00:00:00Z"))}</span>
							))}
					</div>
					{!demo && (
						<div className="ec-chart-total" aria-live="polite">
							{ar ? "الإجمالي" : "Total"} · {metric === "messages" ? msgs : joined}{" "}
							<b>{total.toLocaleString(i18n.resolvedLanguage)}</b>
						</div>
					)}
				</>
			)}
		</section>
	);
}

export function Ring({ value }: { value: number }): React.JSX.Element {
	return (
		<svg aria-hidden="true" className="ec-ring" viewBox="0 0 44 44">
			<circle cx="22" cy="22" r="18" stroke="currentColor" strokeOpacity=".18" strokeWidth="4.6" fill="none" />
			<circle
				pathLength="100"
				cx="22"
				cy="22"
				r="18"
				strokeWidth="4.6"
				stroke="currentColor"
				strokeLinecap="round"
				strokeDasharray={`${value} 100`}
				fill="none"
				transform="rotate(-90 22 22)"
			/>
		</svg>
	);
}
export function Bars({ data }: { data: number[] }): React.JSX.Element {
	const max = Math.max(1, ...data);
	return (
		<span className="ec-bars" aria-hidden="true" dir="ltr">
			{data.map((v, i) => (
				<i key={i} style={{ height: `${Math.max(5, (v * 100) / max)}%` }} />
			))}
		</span>
	);
}
