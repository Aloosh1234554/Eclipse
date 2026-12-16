import { Hono } from "hono";
import { type ApiBindings } from "@api/context";
import { instanceConfig } from "@config/instance";
import { botVersion } from "@lib/bot";
import { BOT_FEATURE_KEYS, type SiteInfo } from "@testify/shared";

/** Public Eclipse settings for the landing page, guide, dashboard and privacy notice. */
export function siteRoutes(): Hono<ApiBindings> {
	return new Hono<ApiBindings>().get("/", (context) => {
		const { defaultPrefix, operator } = instanceConfig();
		const body: SiteInfo = {
			dashboard: context.get("env").DASHBOARD_ENABLED,
			defaultPrefix,
			operator,
			version: botVersion(),
			featuresOff: BOT_FEATURE_KEYS.filter((key) => context.get("client").featuresOff.has(key)),
		};
		return context.json(body);
	});
}
