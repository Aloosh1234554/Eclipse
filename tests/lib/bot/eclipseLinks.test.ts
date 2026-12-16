import { INSTANCE_DEFAULTS, useInstance } from "@config/instance";
import { inviterGreeting } from "@lib/bot/inviterGreeting.util";
import { projectLinkRows } from "@lib/bot/projectLinks.util";
import { helpLinks } from "@lib/info/helpPages.util";

afterEach(() => useInstance(INSTANCE_DEFAULTS));

describe("Eclipse public buttons", () => {
	it("leaves no empty row when no support channel exists", () => {
		useInstance({ ...INSTANCE_DEFAULTS, supportServer: null });
		expect(helpLinks()).toEqual([]);
		expect(projectLinkRows()).toEqual([]);
	});

	it("keeps the setup and support buttons without any source link", () => {
		const supportServer = "https://discord.gg/example";
		const setupUrl = "https://example.org/guilds/1";
		useInstance({ ...INSTANCE_DEFAULTS, supportServer });
		const message = inviterGreeting({ bot: "Eclipse", server: "S", prefix: "e!", setupUrl });
		expect(JSON.stringify(message)).toContain(setupUrl);
		for (const value of [message, helpLinks(), projectLinkRows()]) {
			const text = JSON.stringify(value);
			expect(text).toContain(supportServer);
			expect(text).not.toMatch(/github\.com|المصدر الأصلي|Testify/i);
		}
	});
});
