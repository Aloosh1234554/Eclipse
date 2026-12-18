import { type Example } from "@/features/commands/example";

const width = 480;
const font = 'Cairo, Rubik, "Segoe UI", sans-serif';
const accents: Record<string, string> = {
	music: "#72ddcc",
	levelling: "#c2a1ff",
	economy: "#ffd18a",
	moderation: "#f599a4",
	tickets: "#8acbff",
	games: "#f0a4eb",
	community: "#9cbaff",
	giveaway: "#fcacda",
};

/** Only load one matching card when the Arabic example opens. The source images
 * are rendered with sample data and never depend on an authenticated session. */
const cards = new Map<string, string>([
	["rank", "/card-examples/rank.webp"],
	["profile", "/card-examples/profile.webp"],
	["profile view", "/card-examples/profile.webp"],
	["user-info", "/card-examples/user.webp"],
	["server-info", "/card-examples/server.webp"],
	["help", "/card-examples/help.webp"],
	["ticket setup", "/card-examples/ticket.webp"],
	["giveaway start", "/card-examples/giveaway.webp"],
	["welcome test", "/card-examples/welcome.webp"],
	["leaderboard", "/card-examples/levels.webp"],
	["leaderboard levels", "/card-examples/levels.webp"],
]);

export async function loadExampleCard(example: Example): Promise<HTMLImageElement | null> {
	const src = example.arabic ? cards.get(example.key) : undefined;
	if (!src || typeof CanvasRenderingContext2D === "undefined") return null;
	const image = new Image();
	image.src = src;
	try {
		await image.decode();
		return image.naturalWidth > 0 && image.naturalHeight > 0 ? image : null;
	} catch {
		return null;
	}
}

/** Draw one local, downloadable image only when an example opens. No server data or remote images. */
export function renderExample(example: Example, card?: HTMLImageElement | null): string | null {
	if (typeof CanvasRenderingContext2D === "undefined") return null;
	const canvas = document.createElement("canvas");
	const ctx = canvas.getContext("2d");
	if (!ctx) return null;
	const { key, fields, result, labels, arabic, category } = example;
	const accent = accents[category] ?? "#bcabff";
	const argumentsShown = fields.filter((f) => f.sample !== "" || f.required);
	const setFont = (size: number, bold = false) => {
		ctx.font = `${bold ? 700 : 500} ${size}px ${font}`;
	};
	setFont(15, true);
	const lines: string[] = [];
	let line = "";
	for (const word of result.split(" ")) {
		const next = line ? line + " " + word : word;
		if (line && ctx.measureText(next).width > 376) {
			lines.push(line);
			line = word;
		} else line = next;
	}
	if (line) lines.push(line);
	const chips: { name: string; value: string; x: number; y: number; size: number }[] = [];
	let x = 22,
		y = 94;
	setFont(13, true);
	for (const f of argumentsShown) {
		const value = f.sample || "<" + f.name + ">";
		const size = Math.min(436, Math.ceil(ctx.measureText(f.name + "  " + value).width) + 30);
		if (x + size > 459) {
			x = 22;
			y += 34;
		}
		chips.push({ name: f.name, value, x, y, size });
		x += size + 7;
	}
	const divider = y + (chips.length ? 43 : 1);
	const boxY = divider + 60;
	const wave = key === "play" || key === "music nowplaying" || key === "music resume" || key === "music pause";
	const bar = key === "rank" || key === "music volume" || key === "poll";
	const extra = wave ? 35 : bar ? 21 : 0;
	const cardHeight = card ? Math.round((card.naturalHeight * 438) / card.naturalWidth) : 0;
	const height = card ? boxY + cardHeight + 21 : boxY + lines.length * 23 + extra + 46;
	canvas.width = width * 2;
	canvas.height = height * 2;
	ctx.scale(2, 2);
	function rect(x: number, y: number, w: number, h: number, r: number, fill: string | CanvasGradient) {
		if (!ctx) return;
		ctx.fillStyle = fill;
		ctx.beginPath();
		ctx.roundRect(x, y, w, h, r);
		ctx.fill();
	}
	function text(s: string, x: number, y: number, size: number, color: string, bold = false, rtl = false, max = 435) {
		if (!ctx) return;
		ctx.direction = rtl ? "rtl" : "ltr";
		ctx.textAlign = rtl ? "right" : "left";
		ctx.textBaseline = "middle";
		ctx.fillStyle = color;
		setFont(size, bold);
		ctx.fillText(s, x, y, max);
	}
	const bg = ctx.createLinearGradient(0, 0, width, height);
	bg.addColorStop(0, "#18112e");
	bg.addColorStop(0.54, "#0c081a");
	bg.addColorStop(1, "#23153d");
	rect(0, 0, width, height, 0, bg);
	const glow = ctx.createRadialGradient(417, 0, 0, 417, 0, 149);
	glow.addColorStop(0, accent + "30");
	glow.addColorStop(1, "transparent");
	rect(0, 0, width, height, 0, glow);
	text("#", 19, 22, 22, "#9999b9", true);
	text("general", 42, 23, 15, "#ebebfc", true);
	text(labels.sample, arabic ? 458 : 334, 23, 13, "#e4defd", true, arabic, 125);
	rect(0, 45, width, 1, 0, "#ffffff1a");
	text("/" + key, 22, 70, 19, "#ded4ff", true);
	for (const chip of chips) {
		rect(chip.x, chip.y, chip.size, 27, 6, "#ffffff12");
		setFont(13, true);
		const nameWidth = ctx.measureText(chip.name).width;
		text(chip.name, chip.x + 9, chip.y + 13, 13, accent, true);
		const rtl = /[\u0600-\u06ff]/.test(chip.value);
		text(
			chip.value,
			rtl ? chip.x + chip.size - 10 : chip.x + nameWidth + 20,
			chip.y + 13,
			13,
			"#ffffff",
			false,
			rtl,
			Math.max(1, chip.size - nameWidth - 29),
		);
	}
	rect(18, divider, width - 36, 1, 0, "#ffffff20");
	const cy = divider + 33;
	const halo = ctx.createRadialGradient(32, cy - 5, 2, 35, cy, 18);
	halo.addColorStop(0, "#4c398c");
	halo.addColorStop(1, "#100d25");
	rect(17, cy - 18, 36, 36, 18, halo);
	ctx.beginPath();
	ctx.ellipse(35, cy, 16, 5, -0.45, 0, Math.PI);
	ctx.strokeStyle = "#ffc58f";
	ctx.lineWidth = 2;
	ctx.stroke();
	ctx.beginPath();
	ctx.ellipse(35, cy, 16, 5, -0.45, Math.PI, Math.PI * 2);
	ctx.strokeStyle = "#b99aff";
	ctx.lineWidth = 1;
	ctx.stroke();
	text("✦", 39, cy - 8, 12, "#ffdfb9", true);
	text("Eclipse", 63, cy, 17, "#f9f7ff", true);
	rect(135, cy - 10, 36, 20, 5, "#6854d8");
	text("APP", 142, cy, 11, "white", true);
	text(labels.output, arabic ? 458 : 323, cy, 13, "#c1bfd7", false, arabic, 135);
	if (card) {
		ctx.save();
		ctx.beginPath();
		ctx.roundRect(21, boxY, 438, cardHeight, 11);
		ctx.clip();
		ctx.drawImage(card, 21, boxY, 438, cardHeight);
		ctx.restore();
		return canvas.toDataURL("image/png");
	}
	const boxH = height - boxY - 21;
	rect(21, boxY, 438, boxH, 10, "#ffffff0e");
	rect(21, boxY, 4, boxH, 2, accent);
	lines.forEach((s, i) => text(s, arabic ? 442 : 41, boxY + 24 + i * 23, 15, "#f6f5ff", true, arabic, 400));
	if (wave)
		for (let i = 0; i < 80; i++) {
			const h = 4 + Math.abs(Math.sin(i * 0.53) * Math.cos(i * 0.13)) * 19;
			rect(41 + 5 * i, height - 45 - h / 2, 3, h, 1.5, i < 35 ? accent : "#77748c");
		}
	if (bar) {
		rect(41, height - 44, 396, 7, 4, "#ffffff22");
		rect(41, height - 44, key === "music volume" ? 238 : 285, 7, 4, accent);
	}
	return canvas.toDataURL("image/png");
}
