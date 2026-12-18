import { type Image, loadImage } from "@napi-rs/canvas";
import { type AttachmentBuilder } from "discord.js";
import { type CommandInput } from "@core/command";
import { assetPath } from "@core/paths";
import {
	createCanvas,
	drawAvatarOrInitial,
	roundedRect,
	type SKRSContext2D,
	toAttachment,
} from "@lib/canvas/canvas.util";
import { DISPLAY, drawText } from "@lib/canvas/text.util";
import { type CardDesign, DEFAULT_CARD_DESIGN } from "@testify/shared";

let artwork: Promise<Image | null> | undefined;
export const SKY_WIDTH = 1200;
export const SKY_HEIGHT = 400;

/** The centre of the planet in orbit-sky.png. Move the image without reversing its orbit. */
export function planetCenter(width: number, side: CardDesign["side"]): number {
	return width * (side === "left" ? 0.776 : 0.224);
}

/** Keep text available in channels where the bot cannot post images. */
export function canAttachCard({ guild, channel }: Pick<CommandInput, "guild" | "channel">): boolean {
	if (!guild) return true;
	const me = guild.members.me;
	return !!(me && channel && !channel.isDMBased() && channel.permissionsFor(me).has("AttachFiles"));
}

/** One bundled texture for the process. The dashboard never supplies a remote image URL. */
export async function nightSky(
	draw: SKRSContext2D,
	width: number,
	height: number,
	design: CardDesign = DEFAULT_CARD_DESIGN,
): Promise<void> {
	artwork ??= loadImage(assetPath("eclipse", "orbit-sky.png")).catch(() => null);
	const sky = await artwork;
	draw.save();
	draw.beginPath();
	draw.rect(0, 0, width, height);
	draw.clip();
	const focus = planetCenter(width, design.side);
	draw.fillStyle = "#080413";
	draw.fillRect(0, 0, width, height);
	if (sky) {
		const w = (sky.width * height) / sky.height;
		const offset = focus - w * 0.776;
		// Wide headers need a little more negative space than the standard 3:1 artwork.
		if (Math.abs(offset) > 0.5 || offset + w < width - 0.5) {
			draw.drawImage(sky, 0, 0, sky.width * 0.54, sky.height, 0, 0, width, height);
		}
		draw.drawImage(sky, offset, 0, w, height);
		for (const edge of [offset, offset + w]) {
			if (edge < 1 || edge > width - 1) continue;
			const feather = draw.createLinearGradient(edge - 0.056 * w, 0, edge + 0.056 * w, 0);
			feather.addColorStop(0, "#08041300");
			feather.addColorStop(0.5, "#080413");
			feather.addColorStop(1, "#08041300");
			draw.fillStyle = feather;
			draw.fillRect(edge - 0.056 * w, 0, w * 0.112, height);
		}
	}
	if (design.scene !== "totality" || !sky) {
		const glow = draw.createRadialGradient(focus, height * 0.46, 5, focus, height * 0.46, width * 0.85);
		glow.addColorStop(0, design.scene === "night" ? "#14063299" : "#683aff5c");
		glow.addColorStop(1, design.scene === "night" ? "#090519aa" : "#0b062889");
		draw.fillStyle = glow;
		draw.fillRect(0, 0, width, height);
		if (design.scene === "nebula") {
			for (let i = 1; i < 164; i++) {
				draw.beginPath();
				draw.arc((i * 643) % width, (i * i * 31 + 17) % height, i % 8 === 0 ? 1.7 : 0.75, 0, Math.PI * 2);
				draw.fillStyle = i % 7 === 0 ? "#e7ddffcc" : "#f7efff65";
				draw.fill();
			}
		}
	}
	const shade = draw.createLinearGradient(design.side === "left" ? 0 : width, 0, design.side === "left" ? width : 0, 0);
	shade.addColorStop(0, "#0a061300");
	shade.addColorStop(0.39, "#28194e33");
	shade.addColorStop(0.72, "#05031200");
	draw.fillStyle = shade;
	draw.fillRect(0, 0, width, height);
	draw.restore();
}

export function orbitMark(draw: SKRSContext2D, x: number, y: number, accent: string): void {
	draw.save();
	draw.translate(x, y);
	const ring = draw.createLinearGradient(-19, 6, 18, -6);
	ring.addColorStop(0, accent);
	ring.addColorStop(0.58, "#eadcff");
	ring.addColorStop(1, "#ffc58f");
	draw.strokeStyle = ring;
	draw.lineWidth = 2;
	draw.beginPath();
	draw.arc(0, 0, 13, -0.37, Math.PI * 1.47);
	draw.stroke();
	draw.beginPath();
	draw.ellipse(0, 0, 20, 5, -0.41, -0.48, Math.PI + 0.52);
	draw.stroke();
	draw.fillStyle = "#fff2d9";
	draw.beginPath();
	draw.translate(9, -10);
	draw.moveTo(0, -7);
	for (let i = 0; i < 4; i++) {
		draw.quadraticCurveTo(0.8, -0.8, 7, 0);
		draw.rotate(Math.PI / 2);
	}
	draw.fill();
	draw.restore();
}

export function cardBrand(draw: SKRSContext2D, x: number, y: number, design: CardDesign): void {
	orbitMark(draw, x + 20, y, design.accent);
	drawText(draw, design.signature || "ECLIPSE", x + 55, y, {
		size: 21,
		weight: 700,
		colour: "#e7dcff",
		family: DISPLAY,
		maxWidth: 460,
	});
}

interface MemberArt {
	displayName: string;
	avatarUrl: string;
	design?: CardDesign | undefined;
}
export async function memberArt(data: MemberArt) {
	const design = data.design ?? DEFAULT_CARD_DESIGN;
	const canvas = createCanvas(SKY_WIDTH, SKY_HEIGHT);
	const draw = canvas.getContext("2d");
	await nightSky(draw, SKY_WIDTH, SKY_HEIGHT, design);
	const left = design.side === "left" ? 54 : 516;
	const x = left + 206;
	cardBrand(draw, left, 56, design);
	draw.save();
	draw.beginPath();
	draw.arc(left + 81, 204, 86, 0, Math.PI * 2);
	draw.shadowBlur = 26;
	draw.shadowColor = design.accent;
	draw.strokeStyle = design.accent;
	draw.lineWidth = 4;
	draw.stroke();
	draw.restore();
	await drawAvatarOrInitial(draw, data.avatarUrl, left, 123, 162, data.displayName, "#512492");
	drawText(draw, data.displayName, x, 147, {
		size: 57,
		minSize: 32,
		maxWidth: 455,
		weight: 700,
		family: DISPLAY,
		colour: "#ffffff",
	});
	return { canvas, draw, x, design, left };
}
export interface IdentityCard extends MemberArt {
	kind: "profile" | "member" | "server" | "welcome";
	caption: string;
	detail: string;
}

export async function renderIdentity(data: IdentityCard): Promise<AttachmentBuilder> {
	const { canvas, draw, x, design, left } = await memberArt(data);
	drawText(draw, data.caption, x, 216, { size: 33, minSize: 23, maxWidth: 460, weight: 700, colour: "#f4ebff" });
	drawText(draw, data.detail, x, 270, { size: 26, minSize: 21, maxWidth: 460, colour: "#e0d3fa" });
	const names = { profile: "PROFILE", member: "MEMBER", server: "SERVER", welcome: "WELCOME" };
	const rule = draw.createLinearGradient(left, 0, left + 40, 0);
	rule.addColorStop(0, design.accent);
	rule.addColorStop(1, "#ffca99");
	draw.fillStyle = rule;
	roundedRect(draw, left, 337, 40, 4, 2);
	draw.fill();
	drawText(draw, names[data.kind], left + 57, 339, { size: 19, weight: 700, colour: "#ddd1ff", family: DISPLAY });
	return toAttachment(canvas, data.kind + ".png").setDescription(
		[data.displayName, data.caption, data.detail].join(" · ").slice(0, 900),
	);
}

export async function renderHeader(
	title: string,
	subtitle: string,
	design: CardDesign = DEFAULT_CARD_DESIGN,
): Promise<AttachmentBuilder> {
	const canvas = createCanvas(SKY_WIDTH, SKY_HEIGHT);
	const draw = canvas.getContext("2d");
	await nightSky(draw, SKY_WIDTH, SKY_HEIGHT, design);
	const x = design.side === "left" ? 66 : 538;
	cardBrand(draw, x, 78, design);
	drawText(draw, title, x, 198, { size: 76, minSize: 43, maxWidth: 590, colour: "#ffffff", weight: 700 });
	drawText(draw, subtitle, x, 292, { size: 32, minSize: 23, maxWidth: 590, colour: "#e7d8ff" });
	return toAttachment(canvas, "eclipse.png").setDescription(title + " · " + subtitle);
}
