import { instanceConfig } from "@config/instance";
import { linkButton, row } from "@lib/discord/components.util";

/** Discord rejects empty action rows. Offer only configured server setup and support actions. */
export function projectLinkRows(setupUrl: string | null = null): ReturnType<typeof row>[] {
	const { supportServer } = instanceConfig();
	const buttons = [];
	if (setupUrl) buttons.push(linkButton("إعداد السيرفر", setupUrl));
	if (supportServer) buttons.push(linkButton("سيرفر الدعم", supportServer));
	return buttons.length ? [row(...buttons)] : [];
}
