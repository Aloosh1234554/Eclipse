import ar from "@repo/assets/locales/commands/ar.json";
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { CommandCard } from "@/features/commands/components/CommandCard";
import { CommandExample } from "@/features/commands/components/CommandExample";
import { exampleFor, guideKeys } from "@/features/commands/example";
import illustrations from "@/features/commands/examples.ar.json";
import ownerExamples from "@/features/commands/ownerExamples.ar.json";
import { i18next } from "@/i18n";
import { catalogue } from "@/test/fixtures/bot";
import { renderWithProviders } from "@/test/renderWithProviders";

describe("Command examples", () => {
	// jsdom supports dialog markup but doesn't implement the top layer.
	beforeAll(() => {
		Object.defineProperties(HTMLDialogElement.prototype, {
			showModal: {
				configurable: true,
				value(this: HTMLDialogElement) {
					this.open = true;
				},
			},
			close: {
				configurable: true,
				value(this: HTMLDialogElement) {
					this.open = false;
				},
			},
		});
	});
	afterAll(() => {
		Reflect.deleteProperty(HTMLDialogElement.prototype, "showModal");
		Reflect.deleteProperty(HTMLDialogElement.prototype, "close");
	});
	it("illustrates every public command path with all its real fields and sample values for required fields", () => {
		expect(Object.keys(illustrations).sort()).toEqual([...guideKeys].sort());
		const fields: string[] = [];
		for (const key of guideKeys) {
			const example = exampleFor(key, "ar");
			expect(example.tip.length).toBeGreaterThan(12);
			expect(example.result).not.toBe(example.description);
			for (const field of example.fields) {
				if (field.required) expect(field.sample.length).toBeGreaterThan(0);
				fields.push(key + " --" + field.name);
			}
		}
		expect(fields.sort()).toEqual(
			Object.keys(ar)
				.filter((k) => k.includes(" --") && !k.startsWith("menu:"))
				.sort(),
		);
	});
	it("keeps all owner examples out of the public guide and requires a matching live command", () => {
		const fixture = catalogue.commands.find((c) => c.name === "levelling");
		if (!fixture) throw new Error("Missing levelling fixture");
		expect(Object.keys(ownerExamples)).toHaveLength(11);
		for (const [key, entry] of Object.entries(ownerExamples)) {
			expect(guideKeys).not.toContain(key);
			expect(entry.tip).toMatch(/[ء-ي]/);
			expect(entry.result).toMatch(/[ء-ي]/);
			expect(exampleFor(key, "ar", undefined, ownerExamples).tip).toBe(key);
			expect(exampleFor(key, "ar", { ...fixture, ownerOnly: true }, ownerExamples).tip).toBe(key);
		}
		const live = { ...fixture, name: "blacklist", ownerOnly: true };
		expect(exampleFor("blacklist list", "ar", live, ownerExamples).tip).toBe("blacklist list");
		expect(exampleFor("blacklist", "en", live, ownerExamples).tip).toBe(live.description);
		expect(exampleFor("blacklist", "ar", { ...live, ownerOnly: false }, ownerExamples).tip).toBe(live.description);
	});
	it("renders owner-only Arabic descriptions, sample values and option help in the dashboard", async () => {
		await i18next.changeLanguage("ar");
		const fixture = catalogue.commands.find((c) => c.name === "ban");
		if (!fixture) throw new Error("Missing ban fixture");
		const command = {
			...fixture,
			category: "owner",
			name: "blacklist",
			ownerOnly: true,
			options: [],
			subcommands: [{ name: "remove", description: "Remove a user.", aliases: [], options: fixture.options }],
		};
		const user = userEvent.setup();
		renderWithProviders(<CommandCard command={command} prefix="!" place={null} />);
		const entry = ownerExamples["blacklist remove"];
		expect(screen.getByText(entry.description)).toBeInTheDocument();
		await user.click(screen.getByRole("button", { name: "شرح وصورة /blacklist remove" }));
		const box = within(screen.getByRole("dialog"));
		expect(box.getByText(entry.tip)).toBeInTheDocument();
		expect(box.getByText(entry.help.user)).toBeInTheDocument();
		expect(box.getByRole("img").getAttribute("aria-label")).toContain(entry.result);
	});
	it("changes the image, explanation and fields for a subcommand and closes without running it", async () => {
		await i18next.changeLanguage("ar");
		const user = userEvent.setup();
		renderWithProviders(<CommandExample name="music" prefix="!" />);
		await user.click(screen.getByRole("button", { name: "شرح وصورة /music" }));
		const box = within(screen.getByRole("dialog"));
		await user.selectOptions(box.getByRole("combobox"), "music volume");
		expect(box.getByRole("img").getAttribute("aria-label")).toContain("/music volume");
		expect(box.getByText("percent")).toBeInTheDocument();
		await user.selectOptions(box.getByRole("combobox"), "music loop");
		expect(box.getByText("mode")).toBeInTheDocument();
		expect(box.queryByText("percent")).toBeNull();
		expect(box.getByText("مطلوب")).toBeInTheDocument();
		await user.click(box.getByRole("button", { name: "إغلاق" }));
		expect(screen.queryByRole("dialog")).toBeNull();
	});
	it("limits the selector to the commands returned to a dashboard viewer", async () => {
		const live = catalogue.commands.find((c) => c.name === "levelling");
		if (!live) throw new Error("Missing levelling fixture");
		const user = userEvent.setup();
		renderWithProviders(<CommandExample name="levelling setup" live={live} prefix="!" />);
		await user.click(screen.getByRole("button", { name: /levelling setup/ }));
		expect(screen.getAllByRole("option").map((node) => node.textContent)).toEqual(["/levelling", "/levelling setup"]);
	});
});
