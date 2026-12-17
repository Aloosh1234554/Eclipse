import { Moon, Sun, Monitor } from "lucide-react";
import { useId } from "react";
import { useTranslation } from "react-i18next";
import { useTheme } from "@/hooks/useTheme";

export function Orbit(): React.JSX.Element {
	const id = useId().replaceAll(":", "");
	return (
		<svg aria-hidden="true" viewBox="0 0 44 44" className="ec-orbit" width="36" height="36">
			<defs>
				<linearGradient id={id} x1="0" x2="0.85" y1="0" y2="1">
					<stop stopColor="#d9edff" />
					<stop offset=".48" stopColor="#759fff" />
					<stop offset="1" stopColor="#405dfb" />
				</linearGradient>
			</defs>
			<path
				fill={`url(#${id})`}
				d="M31.3 9.6A16 16 0 1 0 37 26a14.2 14.2 0 0 1-11.3 6C10 32 7.2 10 22 7.8c3.2-.5 6.6.2 9.3 1.8Z"
			/>
			<ellipse
				cx="21.7"
				cy="23.2"
				rx="21.5"
				ry="5.8"
				transform="rotate(-28 21.7 23.2)"
				fill="none"
				stroke={`url(#${id})`}
				strokeWidth="1.65"
			/>
			<path fill="currentColor" d="m32 2 1.7 6.1L40 10l-6.3 1.8L32 18l-1.7-6.2L24 10l6.3-1.9z" />
		</svg>
	);
}

export function ThemeChooser(): React.JSX.Element {
	const { theme, setTheme } = useTheme();
	const ar = useTranslation().i18n.resolvedLanguage === "ar";
	return (
		<div className="ec-choose" role="group" aria-label={ar ? "وضع العرض" : "Color mode"}>
			{(
				[
					["light", Sun, ar ? "فاتح" : "Light"],
					["dark", Moon, ar ? "داكن" : "Dark"],
					["system", Monitor, ar ? "حسب الجهاز" : "System"],
				] as const
			).map(([value, Icon, label]) => (
				<button
					type="button"
					key={value}
					aria-pressed={theme === value}
					title={label}
					aria-label={label}
					onClick={() => {
						setTheme(value);
					}}
				>
					<Icon size={15} aria-hidden="true" />
				</button>
			))}
		</div>
	);
}

export function DiscordGlyph(): React.JSX.Element {
	return (
		<svg viewBox="0 0 24 24" width="21" height="21" fill="currentColor" aria-hidden="true">
			<path
				fillRule="evenodd"
				d="M6.2 4.5A19 19 0 0 1 9 3.8l.5 1.1q2.5-.4 5 0l.5-1.1a17 17 0 0 1 4.8 1.5Q23.8 11 23 17.5a17 17 0 0 1-5.8 2.9l-1.2-2 1.9-1-.5-.4a12.6 12.6 0 0 1-10.8 0l-.5.4 1.9 1-1.2 2A17 17 0 0 1 1 17.5Q.2 11 4.2 5.3zM8.3 10a2.1 2.45 0 1 0 .01 4.9A2.1 2.45 0 0 0 8.3 10m7.4 0a2.1 2.45 0 1 0 .01 4.9 2.1 2.45 0 0 0-.01-4.9"
			/>
		</svg>
	);
}
