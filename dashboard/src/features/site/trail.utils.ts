import { type TFunction } from "i18next";

/** Older bookmarks under /docs also open the Eclipse command guide. */
export function trailLabel(pathname: string, t: TFunction): string {
	return /^\/docs(?:\/|$)/.test(pathname) ? t("commands.title") : t("site.docs");
}
