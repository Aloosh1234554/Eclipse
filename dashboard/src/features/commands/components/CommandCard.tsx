import { type CommandAvailability, type CommandSummary } from "@testify/shared";
import { ChevronRight, Lock, Shield } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { Badge, Card, DividedList, Tooltip } from "@/components/primitives";
import { featureLook } from "@/config/features";
import { type CommandPlace } from "@/features/commands/commands.utils";
import { CommandExample } from "@/features/commands/components/CommandExample";
import { CommandSwitch } from "@/features/commands/components/CommandSwitch";
import { type OwnerGuide } from "@/features/commands/example";
import ownerExamples from "@/features/commands/ownerExamples.ar.json";
import { permissionLabel } from "@/features/commands/permissions.labels";
import { cn } from "@/lib/cn";

export function CommandCard({
	command,
	prefix,
	place,
	availability,
	onToggle,
}: {
	command: CommandSummary;
	prefix: string;
	place: CommandPlace | null;
	availability?: CommandAvailability;
	onToggle?: (on: boolean) => void;
}): React.JSX.Element {
	const { t, i18n } = useTranslation();
	const ownerGuide: OwnerGuide | undefined =
		command.ownerOnly && i18n.resolvedLanguage === "ar" ? ownerExamples : undefined;
	const ownerEntry = ownerGuide?.[command.name];
	const { icon: Icon, tint } = featureLook(command.category);

	const off = availability === "off-here" || availability === "off-everywhere";

	return (
		<Card padding="compact" className={cn("flex flex-col gap-3", off && "border-dashed")}>
			<div className="flex items-start gap-3">
				<span className={cn("rounded-card bg-muted mt-0.5 shrink-0 p-2", tint)} aria-hidden="true">
					<Icon size={18} />
				</span>

				<div className="min-w-0 flex-1">
					<div className="flex flex-wrap items-center gap-2">
						<code dir="ltr" className="font-mono text-sm font-medium">
							/{command.name}
						</code>
						{command.aliases.map((alias) => (
							<Tooltip key={alias} label={t("commands.alsoAnswers", { alias: `${prefix}${alias}` })}>
								<code
									tabIndex={0}
									className="bg-muted text-muted-foreground rounded-chip px-2 py-0.5 font-mono text-xs"
								>
									{prefix}
									{alias}
								</code>
							</Tooltip>
						))}
						{command.ownerOnly && (
							<Badge tone="warning">
								<Lock size={11} aria-hidden="true" className="mr-1 inline" />
								{t("commands.owner")}
							</Badge>
						)}
						{command.nsfw && <Badge tone="warning">{t("commands.nsfw")}</Badge>}
					</div>

					<p className="text-muted-foreground mt-1 text-sm">{ownerEntry?.description ?? command.description}</p>
				</div>

				{availability !== undefined && onToggle !== undefined && (
					<CommandSwitch name={command.name} availability={availability} onChange={onToggle} />
				)}

				{place !== null && (
					<Link
						to={place.path}
						className="text-accent hover:bg-muted rounded-card group flex shrink-0 items-center gap-1 px-2 py-1 text-xs font-medium transition-colors duration-150"
					>
						{t("commands.configure")}
						<ChevronRight
							size={13}
							aria-hidden="true"
							className="transition-transform duration-200 ease-out group-hover:translate-x-0.5"
						/>
					</Link>
				)}
			</div>

			<div className="flex flex-wrap items-center gap-3">
				<CommandExample name={command.name} prefix={prefix} live={command} ownerGuide={ownerGuide} />
				{command.permissions.length > 0 && (
					<p className="text-muted-foreground flex items-center gap-2 text-xs">
						<Shield size={12} aria-hidden="true" className="shrink-0" />
						{t("commands.needs", {
							permissions: command.permissions.map((flag) => permissionLabel(flag, t)).join(t("common.listSeparator")),
						})}
					</p>
				)}
			</div>
			{command.subcommands.length > 0 && (
				<DividedList>
					{command.subcommands.map((subcommand) => (
						<li key={subcommand.name} className="flex flex-wrap items-baseline gap-x-2 gap-y-1 px-3 py-2">
							<code dir="ltr" className="font-mono text-xs">
								/{command.name} {subcommand.name}
							</code>
							<span className="text-muted-foreground min-w-0 basis-40 grow text-xs">
								{ownerGuide?.[command.name + " " + subcommand.name]?.description ?? subcommand.description}
							</span>
							<CommandExample
								name={command.name + " " + subcommand.name}
								prefix={prefix}
								live={command}
								ownerGuide={ownerGuide}
							/>
						</li>
					))}
				</DividedList>
			)}

			{command.options.length > 0 && (
				<ul className="flex flex-wrap gap-2">
					{command.options.map((option) => (
						<Tooltip
							key={option.name}
							label={`${ownerEntry?.help?.[option.name] ?? option.description} (${option.type})`}
						>
							<li
								tabIndex={0}
								className={cn(
									"rounded-chip px-2 py-0.5 font-mono text-xs",
									option.required ? "bg-accent-wash text-accent" : "bg-muted text-muted-foreground",
								)}
							>
								{option.name}
								{option.required ? "" : "?"}
							</li>
						</Tooltip>
					))}
				</ul>
			)}
		</Card>
	);
}
