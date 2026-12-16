import { loadImage } from "@napi-rs/canvas";
import { type AttachmentBuilder } from "discord.js";
import { createCanvas, drawAvatarOrInitial, roundedRect, safeToDecode, toAttachment } from "@lib/canvas/canvas.util";
import { DISPLAY, drawText } from "@lib/canvas/text.util";
import { formatNumber } from "@lib/format/format.util";

/** The join card: avatar, name, and which member they are. */

const WIDTH = 1024;
const HEIGHT = 400;
const PALETTE = {
	from: "#09081D",
	to: "#37235F",
	accent: "#B296FF",
	text: "#ffffff",
	muted: "#E5D9FA",
	scrim: "rgba(0, 0, 0, 0.55)",
} as const;

export interface WelcomeCardData {
	displayName: string;
	avatarUrl: string;
	serverName: string;
	/** Which member they are — 1 for the very first. */
	memberCount: number;
	background?: Buffer | null;
}

interface WelcomeCardText {
	heading: string;
	name: string;
	position: string;
}

function welcomeCardText(data: WelcomeCardData): WelcomeCardText {
	return {
		heading: `أهلاً بك في ${data.serverName}`,
		name: data.displayName,
		position: `العضو رقم ${formatNumber(data.memberCount)}`,
	};
}

/** A background rect that covers the card without distortion, like CSS `object-fit: cover`. */
export function coverRect(
	source: { width: number; height: number },
	target: { width: number; height: number },
): { x: number; y: number; width: number; height: number } {
	if (source.width <= 0 || source.height <= 0) {
		return { x: 0, y: 0, ...target };
	}

	const scale = Math.max(target.width / source.width, target.height / source.height);
	const width = source.width * scale;
	const height = source.height * scale;

	return { x: (target.width - width) / 2, y: (target.height - height) / 2, width, height };
}

export async function renderWelcomeCard(data: WelcomeCardData): Promise<AttachmentBuilder> {
	const canvas = createCanvas(WIDTH, HEIGHT);
	const draw = canvas.getContext("2d");
	const copy = welcomeCardText(data);

	let painted = false;
	if (data.background && safeToDecode(data.background)) {
		try {
			const image = await loadImage(data.background);
			const rect = coverRect(image, { width: WIDTH, height: HEIGHT });
			draw.drawImage(image, rect.x, rect.y, rect.width, rect.height);

			// A scrim over the uploaded image, so white text stays readable on a bright one.
			draw.fillStyle = PALETTE.scrim;
			draw.fillRect(0, 0, WIDTH, HEIGHT);
			painted = true;
		} catch {
			painted = false;
		}
	}

	if (!painted) {
		const gradient = draw.createLinearGradient(0, 0, WIDTH, HEIGHT);
		gradient.addColorStop(0, PALETTE.from);
		gradient.addColorStop(1, PALETTE.to);
		draw.fillStyle = gradient;
		draw.fillRect(0, 0, WIDTH, HEIGHT);
	}

	if (!painted) {
		const glow = draw.createRadialGradient(510, 115, 65, 510, 115, 294);
		glow.addColorStop(0, "#9458f091");
		glow.addColorStop(1, "#693fff00");
		draw.fillStyle = glow;
		draw.fillRect(0, 0, WIDTH, HEIGHT);
		for (let i = 1; i < 116; i++) {
			const x = ((i * 3037) % 996) + 14;
			const y = ((i * i * 151) % 358) + 18;
			if ((x > 270 && x < 750 && y > 213) || (x < 210 && y < 66)) continue;
			const radius = i % 12 === 0 ? 2 : 0.85;
			draw.fillStyle = i % 12 === 0 ? "#ffdda5" : "#cdc3ff85";
			draw.beginPath();
			draw.arc(x, y, radius, 0, Math.PI * 2);
			draw.fill();
		}
		draw.strokeStyle = "#c3aaff7a";
		draw.lineWidth = 2;
		draw.beginPath();
		draw.ellipse(512, 129, 208, 45, -0.22, 0, Math.PI * 2);
		draw.stroke();
	}
	draw.strokeStyle = PALETTE.accent;
	draw.lineWidth = 4;
	roundedRect(draw, 4, 4, WIDTH - 8, HEIGHT - 8, 28);
	draw.stroke();

	drawText(draw, "E C L I P S E", 42, 42, { size: 16, weight: 700, colour: "#FFD19A" });
	const avatarSize = 190;
	const avatarX = (WIDTH - avatarSize) / 2;
	const avatarY = 34;

	draw.beginPath();
	draw.arc(avatarX + avatarSize / 2, avatarY + avatarSize / 2, avatarSize / 2 + 6, 0, Math.PI * 2);
	draw.fillStyle = PALETTE.accent;
	draw.fill();

	await drawAvatarOrInitial(draw, data.avatarUrl, avatarX, avatarY, avatarSize, data.displayName, PALETTE.accent);

	const centre = WIDTH / 2;
	const room = WIDTH - 120;
	drawText(draw, copy.heading, centre, avatarY + avatarSize + 44, {
		size: 30,
		weight: 600,
		colour: PALETTE.muted,
		align: "center",
		maxWidth: room,
		minSize: 18,
	});
	drawText(draw, copy.name, centre, avatarY + avatarSize + 96, {
		size: 45,
		weight: 700,
		family: DISPLAY,
		colour: PALETTE.text,
		align: "center",
		maxWidth: room,
		minSize: 28,
	});
	drawText(draw, copy.position, centre, avatarY + avatarSize + 145, {
		size: 26,
		colour: PALETTE.muted,
		align: "center",
		maxWidth: room,
	});

	return toAttachment(canvas, "welcome.png");
}
