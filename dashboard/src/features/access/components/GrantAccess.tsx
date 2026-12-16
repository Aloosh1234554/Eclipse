import { ACCESS_LIMITS, type AccessArea, idFromQuery } from "@testify/shared";
import { CheckCircle2 } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { Field, FIELD, Refusal, RowActions, SettingRows, Warning } from "@/components/form";
import { Avatar, Badge, Button } from "@/components/primitives";
import { refusalKey } from "@/features/access/access.utils";
import { AreaPicker } from "@/features/access/components/AreaPicker";
import { useAccessList, useGrantAccess } from "@/features/access/useAccess";
import { useMemberSearch } from "@/features/warnings/useWarnings";
import { useDebounced } from "@/hooks/useDebounced";
import { sanitiseInput } from "@/lib/sanitise";

/** Both entry points use the server's existing administrator-only grant route. */
export function GrantAccess({ guildId, guildName }: { guildId: string; guildName: string }): React.JSX.Element {
	const { t } = useTranslation();
	const list = useAccessList(guildId, true);
	const grant = useGrantAccess(guildId);
	const [typed, setTyped] = useState("");
	const [areas, setAreas] = useState<AccessArea[]>([]);
	const userId = idFromQuery(typed);
	const full = (list.data?.people.length ?? 0) >= ACCESS_LIMITS.maxPeople;
	const known = refusalKey(grant.error);

	// Only look up complete IDs. The grant endpoint rechecks membership and permissions on submission.
	const query = useDebounced(userId ?? "");
	const lookup = useMemberSearch(guildId, query === userId ? query : "");
	const member = lookup.data?.find((match) => match.userId === userId);
	return (
		<SettingRows title={t("access.addTitle")} action={<Badge>{guildName}</Badge>} description={t("access.addBody")}>
			<Field label={t("access.userId")} hint={t("access.userIdHint")} htmlFor="access-user">
				<input
					id="access-user"
					inputMode="numeric"
					dir="ltr"
					autoComplete="off"
					value={typed}
					disabled={grant.isPending || full}
					onChange={(event) => {
						setTyped(sanitiseInput(event.target.value));
						if (grant.isSuccess || grant.isError) grant.reset();
					}}
					className={FIELD}
				/>
			</Field>
			{typed.trim() !== "" && userId === null && <Warning>{t("access.notAnId")}</Warning>}
			{member !== undefined && (
				<div className="flex min-w-0 items-center gap-3" role="status">
					<Avatar name={member.displayName} url={member.avatarUrl} seed={member.userId} size={32} />
					<bdi className="truncate font-medium">{member.displayName}</bdi>
					<bdi className="text-muted-foreground truncate text-sm">@{member.username}</bdi>
				</div>
			)}
			<AreaPicker value={areas} disabled={grant.isPending || full} onChange={setAreas} />
			{full && <Warning>{t("access.refusedTooMany", { max: ACCESS_LIMITS.maxPeople })}</Warning>}
			{known === null ? (
				<Refusal error={grant.error} />
			) : (
				<Warning>{t(known, { max: ACCESS_LIMITS.maxPeople })}</Warning>
			)}
			{grant.isSuccess && (
				<div role="status" className="flex flex-wrap items-center gap-2 text-sm">
					<CheckCircle2 size={16} aria-hidden="true" />
					{t("common.saved")}
					<Link className="text-accent hover:underline" to={`/guilds/${guildId}/access/${grant.data.userId}`}>
						<bdi>@{grant.data.username}</bdi>
					</Link>
				</div>
			)}
			{known === "access.refusedGiven" && userId !== null && (
				<Link className="text-accent block text-sm hover:underline" to={`/guilds/${guildId}/access/${userId}`}>
					{t("access.screensTitle")}
				</Link>
			)}
			<RowActions>
				<Button
					disabled={userId === null || areas.length === 0 || grant.isPending || full}
					onClick={() => {
						if (userId === null) return;
						grant.mutate(
							{ userId, areas },
							{
								onSuccess: () => {
									setTyped("");
									setAreas([]);
								},
							},
						);
					}}
				>
					{t("access.give", { count: areas.length })}
				</Button>
			</RowActions>
		</SettingRows>
	);
}
