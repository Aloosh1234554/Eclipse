import { DEFAULT_CARD_DESIGN } from "@testify/shared";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { CardStudio } from "@/features/commands/components/CardStudio";
import { i18next } from "@/i18n";
import { renderWithProviders } from "@/test/renderWithProviders";
import { server } from "@/test/setup";
it("previews the guild design and only writes on explicit save", async () => {
	await i18next.changeLanguage("ar");
	const user = userEvent.setup();
	const guildId = "900000000000000001";
	const url = "/api/guilds/" + guildId + "/commands/cards";
	const writes: unknown[] = [];
	server.use(
		http.get(url, () => HttpResponse.json(DEFAULT_CARD_DESIGN)),
		http.put(url, async ({ request }) => {
			const body = await request.json();
			writes.push(body);
			return HttpResponse.json(body);
		}),
	);
	renderWithProviders(<CardStudio guildId={guildId} />);
	await user.click(screen.getByRole("button", { name: /تصميم بطاقات/ }));
	const label = await screen.findByLabelText("توقيع البطاقة");
	await user.clear(label);
	await user.type(label, "Abo Ali");
	await user.selectOptions(screen.getByLabelText("موضع الأفتار"), "right");
	expect(screen.getByRole("img", { name: "معاينة بطاقة الرتبة" })).toHaveClass("right");
	expect(writes).toHaveLength(0);
	await user.click(screen.getByRole("button", { name: "حفظ التصميم" }));
	expect(await screen.findByText("انحفظ التصميم")).toBeInTheDocument();
	expect(writes).toEqual([{ ...DEFAULT_CARD_DESIGN, signature: "Abo Ali", side: "right" }]);
});
