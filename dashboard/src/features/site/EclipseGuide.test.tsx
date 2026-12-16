import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { EclipseGuide } from "@/features/site/EclipseGuide";
import { i18next } from "@/i18n";
import { siteInfo } from "@/test/fixtures/site";
import { renderWithProviders } from "@/test/renderWithProviders";
import { server } from "@/test/setup";

describe("Eclipse command guide", () => {
	it("finds a command by its Arabic shortcut and excludes repository links and switched-off features", async () => {
		await i18next.changeLanguage("ar");
		server.use(
			http.get("/api/site", () => HttpResponse.json({ ...siteInfo, defaultPrefix: "x!", featuresOff: ["music"] })),
		);
		const user = userEvent.setup();
		const { container } = renderWithProviders(<EclipseGuide />);
		expect(await screen.findByText("x!مساعدة")).toBeInTheDocument();
		expect(screen.queryByText("/play")).toBeNull();
		expect(container.querySelector('a[href*="github.com"], a[href*="source-code"]')).toBeNull();
		await user.type(screen.getByRole("searchbox"), "x!رتبتي");
		expect(screen.getByText("/rank")).toBeInTheDocument();
		expect(screen.getByRole("heading", { name: "دليل الأوامر" })).toBeInTheDocument();
		expect(screen.queryByText("/help")).toBeNull();
	});
});
