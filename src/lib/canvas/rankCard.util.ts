import { type AttachmentBuilder } from "discord.js";
import { roundedRect, toAttachment } from "@lib/canvas/canvas.util";
import { memberArt, planetCenter } from "@lib/canvas/eclipseCard.util";
import { DISPLAY, drawText } from "@lib/canvas/text.util";
import { formatNumber } from "@lib/format/format.util";
import { type CardDesign } from "@testify/shared";

/** The `/rank` card. */

export interface RankCardData {
	displayName: string;
	avatarUrl: string;
	level: number;
	/** `null` when the member is not on the board yet. */
	rank: number | null;
	xp: number;
	progress: number;
	needed: number;
	/** Anything above 1 draws a boost badge. */
	multiplier?: number;
	design?: CardDesign;
}

export function barFill(progress: number, needed: number, trackWidth: number): number {
	if (needed <= 0) return trackWidth;

	const fraction = Math.max(0, Math.min(1, progress / needed));
	return Math.round(trackWidth * fraction);
}

export async function renderRankCard(data: RankCardData): Promise<AttachmentBuilder> {
	const { draw, canvas, design, x } = await memberArt(data);
	const trackWidth = 450;
	const level = "المستوى " + formatNumber(data.level);
	const pos = data.rank === null ? "بلا ترتيب" : "#" + formatNumber(data.rank);
	const xp = formatNumber(data.progress) + " / " + formatNumber(data.needed) + " XP";
	drawText(draw, level, x, 215, { size: 32, weight: 700, colour: "#f0eaff", maxWidth: 275 });
	if ((data.multiplier ?? 1) > 1)
		drawText(draw, "×" + String(data.multiplier) + " XP", x + trackWidth, 214, {
			size: 24,
			weight: 700,
			colour: "#e4c6ff",
			align: "right",
			maxWidth: 147,
		});
	draw.fillStyle = "#ffffff36";
	roundedRect(draw, x, 256, trackWidth, 16, 8);
	draw.fill();
	const amount = barFill(data.progress, data.needed, trackWidth);
	if (amount > 0) {
		const glow = draw.createLinearGradient(x, 0, x + amount, 0);
		glow.addColorStop(0, "#8551ef");
		glow.addColorStop(0.52, design.accent);
		glow.addColorStop(0.81, "#e4d6ff");
		glow.addColorStop(1, "#ffd19d");
		draw.save();
		draw.fillStyle = glow;
		draw.shadowColor = design.accent;
		draw.shadowBlur = 14;
		roundedRect(draw, x, 256, amount, 16, 8);
		draw.fill();
		draw.restore();
	}
	drawText(draw, xp, x, 314, { size: 25, weight: 600, colour: "#efe7ff", maxWidth: 334 });
	drawText(draw, Math.round((amount / trackWidth) * 100) + "%", x + trackWidth, 314, {
		size: 25,
		weight: 700,
		colour: "#ffffff",
		maxWidth: 100,
		align: "right",
	});
	const cx = planetCenter(canvas.width, design.side) - 9;
	drawText(draw, "الترتيب", cx, 140, { size: 22, weight: 700, colour: "#d8c0ff", align: "center" });
	drawText(draw, pos, cx, 182, {
		size: 43,
		minSize: 24,
		maxWidth: 116,
		weight: 700,
		family: DISPLAY,
		colour: "#ffffff",
		align: "center",
	});
	return toAttachment(canvas, "rank.png").setDescription([data.displayName, level, pos, xp].join(" · "));
}
