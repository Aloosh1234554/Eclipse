import { imageSize } from "image-size";
import { canAttachCard, renderHeader, renderIdentity } from "@lib/canvas/eclipseCard.util";
import { cardDesignSchema, DEFAULT_CARD_DESIGN } from "@testify/shared";
describe("Eclipse command cards", () => {
	it("allows only known scenes, simple colours, short signatures and no custom network targets", () => {
		expect(cardDesignSchema.safeParse(DEFAULT_CARD_DESIGN).success).toBe(true);
		for (const patch of [
			{ scene: "https://example.invalid" },
			{ url: "anything" },
			{ accent: "red" },
			{ side: "top" },
			{ signature: "a".repeat(29) },
			{ signature: "name\nname" },
		]) {
			expect(cardDesignSchema.safeParse({ ...DEFAULT_CARD_DESIGN, ...patch }).success).toBe(false);
		}
	});
	it("keeps help available when guild attachments are blocked", () => {
		const guild = { members: { me: {} } };
		const check = (enabled: boolean) =>
			canAttachCard({
				guild,
				channel: {
					isDMBased: () => false,
					permissionsFor: () => ({ has: (flag: string) => flag === "AttachFiles" && enabled }),
				},
			} as unknown as Parameters<typeof canAttachCard>[0]);
		expect(check(false)).toBe(false);
		expect(check(true)).toBe(true);
		expect(canAttachCard({ guild: null, channel: null })).toBe(true);
	});
	it("renders a right-aligned Arabic profile with an offline avatar fallback", async () => {
		const art = await renderIdentity({
			displayName: "أبو علي",
			avatarUrl: "",
			kind: "profile",
			caption: "هلا بيك",
			detail: "Eclipse",
			design: { ...DEFAULT_CARD_DESIGN, side: "right", scene: "nebula" },
		});
		expect(art.name).toBe("profile.png");
		expect(imageSize(art.attachment as Buffer)).toMatchObject({ width: 1200, height: 400, type: "png" });
		expect(art.description).toContain("أبو علي");
	});
	it("renders a banner even without a guild", async () => {
		const art = await renderHeader("مركز الدعم", "افتح تذكرة");
		expect(art.name).toBe("eclipse.png");
	});
});
