import { createApi } from "@api/server";
import { type Env } from "@config/env";
import { INSTANCE_DEFAULTS, useInstance } from "@config/instance";
import { type SiteInfo } from "@testify/shared";
import { createMockClient } from "@tests/helpers/mocks";

jest.mock("@database/connection", () => ({ databaseConnected: jest.fn(() => true) }));
jest.mock("@lib/infra/http.util", () => ({ fetchJson: jest.fn(), fetchRaw: jest.fn() }));

function api(dashboard: boolean) {
	return createApi(createMockClient(), {
		DASHBOARD_ENABLED: dashboard,
		DASHBOARD_PORT: 3_000,
		DASHBOARD_BIND: "127.0.0.1",
	} as Env);
}

beforeEach(() => jest.clearAllMocks());

describe("GET /api/site", () => {
	/** With the dashboard off the site still answers, and its sign-in button is hidden rather than leading to a refusal. */
	it("says whether the dashboard is on, without a session", async () => {
		const off = (await (await api(false).request("/api/site")).json()) as SiteInfo;
		const on = (await (await api(true).request("/api/site")).json()) as SiteInfo;

		expect(off).toMatchObject({ dashboard: false, operator: null });
		expect(off).not.toHaveProperty("repository");
		expect(on).not.toHaveProperty("repository");
		expect(on.dashboard).toBe(true);
	});

	/** The privacy notice tells people to ask the operator, so it has to be able to say who that is. */
	it("names who runs this copy and its default prefix, from the config file", async () => {
		const operator = { name: "Sam's Servers", contact: "privacy@example.com" };
		useInstance({ ...INSTANCE_DEFAULTS, operator, defaultPrefix: "!" });

		const info = (await (await api(false).request("/api/site")).json()) as SiteInfo;

		expect(info).toMatchObject({ operator, defaultPrefix: "!" });
	});
});

describe("Eclipse public endpoints", () => {
	it.each([true, false])("does not expose a repository or proxy its files (dashboard enabled: %s)", async (enabled) => {
		const app = api(enabled);
		for (const path of ["repository", "traffic", "tree", "file?path=README.md"]) {
			const response = await app.request(`/api/site/${path}`);
			expect(response.status).toBe(404);
		}
	});
});
