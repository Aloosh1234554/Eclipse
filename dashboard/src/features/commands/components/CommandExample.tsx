import { type CommandSummary, commandIsOff, ECLIPSE_ALIASES } from "@testify/shared";
import { Camera, Check, Copy, Download, Shield, X } from "lucide-react";
import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/primitives";
import { categoryLabel } from "@/features/commands/categories.labels";
import { type Example, exampleFor, exampleLanguage, guideKeys, type OwnerGuide } from "@/features/commands/example";
import { loadExampleCard, renderExample } from "@/features/commands/exampleImage";
import { permissionLabel } from "@/features/commands/permissions.labels";
import { useFeaturesOff } from "@/features/site/useFeaturesOff";
import { cn } from "@/lib/cn";
import "./commandExample.css";

interface Props {
	name: string;
	prefix: string;
	live?: CommandSummary;
	ownerGuide?: OwnerGuide | undefined;
	coverCard?: boolean;
}

export function CommandExample(props: Props): React.JSX.Element {
	const { i18n } = useTranslation();
	const [open, setOpen] = useState(false);
	const { labels } = exampleLanguage(i18n.resolvedLanguage);
	return (
		<>
			<button
				type="button"
				aria-label={`${labels.open} /${props.name}`}
				aria-haspopup="dialog"
				onClick={() => setOpen(true)}
				className={cn(
					"example-trigger text-accent inline-flex min-h-9 shrink-0 items-center gap-2 rounded-xl text-xs font-bold",
					props.coverCard ? "example-cover" : "bg-accent-wash px-3",
				)}
			>
				<Camera size={16} aria-hidden="true" />
				{labels.open}
			</button>
			{open && createPortal(<ExampleDialog {...props} dismiss={() => setOpen(false)} />, document.body)}
		</>
	);
}

function ExampleDialog({
	name,
	prefix,
	live,
	ownerGuide,
	dismiss,
}: Props & { dismiss: () => void }): React.JSX.Element {
	const { t, i18n } = useTranslation();
	const ref = useRef<HTMLDialogElement>(null);
	const title = useId();
	const off = useFeaturesOff();
	const [selected, setSelected] = useState(name);
	const [base = ""] = name.split(" ");
	const variants = live
		? [base, ...live.subcommands.map((s) => base + " " + s.name)]
		: guideKeys.filter((key) => key === base || key.startsWith(base + " "));
	const available = variants.filter((key) => !commandIsOff(off, base, key.split(" ")[1]));
	const active = available.includes(selected) ? selected : available[0];
	useLayoutEffect(() => {
		const dialog = ref.current;
		if (!dialog) return;
		dialog.showModal();
		return () => dialog.close();
	}, []);
	const { labels } = exampleLanguage(i18n.resolvedLanguage);
	const family = available.length > 1;
	if (!active)
		return (
			<div role="alert">
				{t("commands.noMatchTitle")}
				<Button onClick={dismiss}>{labels.close}</Button>
			</div>
		);
	const example = exampleFor(active, i18n.resolvedLanguage, live, ownerGuide);
	const aliases = ECLIPSE_ALIASES[active] ?? [];
	return (
		<dialog
			className="command-example bg-card text-foreground border-border"
			ref={ref}
			aria-labelledby={title}
			onCancel={dismiss}
			onClick={(e) => {
				if (e.target === e.currentTarget) dismiss();
			}}
		>
			<div className="example-pane">
				<header className="flex items-center justify-between gap-3 px-5 pt-4 pb-3">
					<div className="min-w-0">
						<p className="text-accent mb-1 text-xs font-bold">
							{categoryLabel(example.category, t)} · {labels.open}
						</p>
						<h2 id={title} className="font-mono text-xl font-bold break-words" dir="ltr">
							/{active}
						</h2>
					</div>
					<Button aria-label={labels.close} variant="secondary" className="size-11 shrink-0 px-0" onClick={dismiss}>
						<X aria-hidden="true" size={20} />
					</Button>
				</header>
				<div className="example-scroll flex min-h-0 flex-col gap-4 overflow-y-auto px-5 pb-5">
					{family && (
						<select
							className="border-border bg-background text-foreground rounded-field min-h-11 w-full shrink-0 border px-3 font-mono text-sm"
							dir="ltr"
							aria-label={labels.choose}
							value={active}
							onChange={(e) => setSelected(e.currentTarget.value)}
						>
							{available.map((key) => (
								<option key={key} value={key}>
									/{key}
								</option>
							))}
						</select>
					)}
					<ExampleContent key={active} example={example} aliases={aliases.map((alias) => prefix + alias)} />
				</div>
			</div>
		</dialog>
	);
}

function ExampleContent({ example, aliases }: { example: Example; aliases: string[] }): React.JSX.Element {
	const { t } = useTranslation();
	const [image, setImage] = useState<string | null>(null);
	const [copy, setCopy] = useState<"idle" | "copied" | "failed">("idle");
	const { labels, key, fields, tip, result, permissions } = example;
	const command = "/" + key;
	const alt = [
		labels.sample,
		command,
		...fields.filter((f) => f.sample).map((f) => f.name + " " + f.sample),
		result,
	].join(" · ");
	useEffect(() => {
		let active = true;
		const fonts = "fonts" in document ? document.fonts.ready.catch(() => undefined) : undefined;
		void Promise.all([loadExampleCard(example), fonts]).then(([card]) => {
			if (active) setImage(renderExample(example, card));
		});
		return () => {
			active = false;
		};
	}, [example]);
	return (
		<>
			<p className="text-sm leading-6" dir="auto">
				{tip}
			</p>
			<figure className="shrink-0">
				{image ? (
					<img alt={alt} className="border-border w-full rounded-2xl border" src={image} />
				) : (
					<div role="img" aria-label={alt} className="bg-muted rounded-2xl p-4 text-sm">
						{alt}
					</div>
				)}
			</figure>
			<div className="flex flex-wrap gap-2">
				{image && (
					<a
						className="bg-primary text-primary-foreground flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl px-3 text-sm font-bold whitespace-nowrap"
						href={image}
						download={`eclipse-${key.replaceAll(" ", "-")}.png`}
					>
						<Download size={17} aria-hidden="true" />
						{labels.save}
					</a>
				)}
				<Button
					variant="secondary"
					onClick={() => {
						void (async () => {
							try {
								await navigator.clipboard.writeText(command);
								setCopy("copied");
							} catch {
								setCopy("failed");
							}
						})();
					}}
				>
					{copy === "copied" ? <Check size={16} aria-hidden="true" /> : <Copy size={16} aria-hidden="true" />}
					{copy === "copied" ? t("docs.copied") : labels.copy}
				</Button>
			</div>
			{copy === "failed" && (
				<p role="status" className="text-sm">
					{labels.copyError}
				</p>
			)}
			{fields.length > 0 && (
				<div>
					<h3 className="mb-2 text-sm font-bold">{labels.fields}</h3>
					<ul className="border-border divide-border divide-y rounded-xl border px-3">
						{fields.map((field) => (
							<li key={field.name} className="py-2.5 text-sm">
								<div className="flex items-center justify-between gap-2">
									<code dir="ltr" className="text-accent font-bold">
										{field.name}
									</code>
									<span className="text-muted-foreground text-xs">
										{field.required ? labels.must : labels.optional}
									</span>
								</div>
								<p dir="auto" className="mt-1 break-words">
									{field.help}
								</p>
							</li>
						))}
					</ul>
				</div>
			)}
			{aliases.length > 0 && (
				<div className="flex flex-wrap gap-2">
					{aliases.map((a) => (
						<code dir="ltr" key={a} className="bg-muted rounded-lg px-2 py-1 text-sm">
							{a}
						</code>
					))}
				</div>
			)}
			{permissions.length > 0 && (
				<p className="text-muted-foreground flex items-center gap-2 text-sm">
					<Shield size={15} aria-hidden="true" className="shrink-0" />
					{t("commands.needs", {
						permissions: permissions.map((p) => permissionLabel(p, t)).join(t("common.listSeparator")),
					})}
				</p>
			)}
		</>
	);
}
