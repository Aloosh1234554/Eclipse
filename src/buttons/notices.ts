import { type ComponentInteraction, defineButton } from "@core/button";
import { UserFacingError } from "@core/errors";
import { modalForm, redrawPanel } from "@lib/discord";
import { parseDuration } from "@lib/format";
import {
	allNotices,
	changeNotice,
	nextTone,
	NOTICE_PANEL_ID,
	noticeBoard,
	noticeEditor,
	postNotice,
	readNotice,
	removeNotice,
} from "@lib/notices";
import { isScheduled, type Notice, NOTICE_LIMITS, NOTICE_TONES, type NoticeTone } from "@testify/shared";

const KEEP_PLACEHOLDER = "البُرّ يُبقِيه حتى تَزْحَفُه";
const START_PLACEHOLDER = "أرسله الآن، أو 30 متر، 2 ساعة، 1 د";

function noticeForm(action: string, args: string[], notice?: Notice): ReturnType<typeof modalForm> {
	const timing =
		notice === undefined
			? [
					{ id: "start", label: "ضعها في", required: false, placeholder: START_PLACEHOLDER },
					{ id: "keep", label: "استمر في ذلك", required: false, placeholder: KEEP_PLACEHOLDER },
				]
			: [];

	return modalForm({
		id: NOTICE_PANEL_ID,
		action,
		args,
		title: notice === undefined ? "إخطار جديد" : "Notification",
		fields: [
			{
				id: "title",
				label: "العنوان",
				maxLength: NOTICE_LIMITS.maxTitle,
				placeholder: "الموسيقى لا تعمل الآن",
				value: notice?.title ?? "",
			},
			{
				id: "body",
				label: "ما يجب أن يعرفه الجميع",
				paragraph: true,
				maxLength: NOTICE_LIMITS.maxBody,
				placeholder: "يوتيوب يرفض البوت. لا يزال SoundCloud يعزف بينما يتم بحثه.",
				value: notice?.body ?? "",
			},
			...timing,
		],
	});
}

function timeForm(
	action: string,
	args: string[],
	field: { label: string; placeholder: string },
): ReturnType<typeof modalForm> {
	return modalForm({
		id: NOTICE_PANEL_ID,
		action,
		args,
		title: "إشعار",
		fields: [{ id: "time", required: false, ...field }],
	});
}

function typedLength(interaction: ComponentInteraction, id: string, label: string): number | null {
	if (!interaction.isModalSubmit()) throw new UserFacingError("افتح الاستمارة مرة أخرى وملءها.");
	const value = interaction.fields.getTextInputValue(id).trim();
	if (value === "") return null;

	const ms = parseDuration(value);
	if (ms === null) {
		throw new UserFacingError(
			`**${label}** يستغرق وقتا طويلا، مثل \`30m\`, \`2h\` أو \`3d\`أو يمكن تركها فارغة.`,
		);
	}
	return ms;
}

const isoAfter = (from: number, ms: number): string => new Date(from + ms).toISOString();

/** Counted from when it goes up while it waits, and from now once it is up. */
const endLabel = (waiting: boolean): string => (waiting ? "استمروا في ذلك، بمجرد أن يرتفع" : "خذها إلى الداخل");

const relative = (iso: string): string => `<t:${String(Math.floor(Date.parse(iso) / 1_000))}:R>`;

function typed(interaction: ComponentInteraction): { title: string; body: string } {
	if (!interaction.isModalSubmit()) throw new UserFacingError("افتح الاستمارة مرة أخرى وملءها.");
	return { title: interaction.fields.getTextInputValue("title"), body: interaction.fields.getTextInputValue("body") };
}

function toneOf(value: string | undefined): NoticeTone {
	return NOTICE_TONES.find((tone) => tone === value) ?? "info";
}

export default defineButton({
	id: NOTICE_PANEL_ID,
	ownerOnly: true,

	async run(interaction, context) {
		// The panel is private to whoever ran it, and ownership is read from the env on every press as well.
		if (!context.client.isOwner(interaction.user.id)) {
			throw new UserFacingError("فقط مالكو البوت يمكنهم تغيير إشعاراتها.");
		}

		const ownerId = interaction.user.id;
		const [first = ""] = context.args;
		const board = async (note?: string): Promise<void> =>
			redrawPanel(interaction, noticeBoard(await allNotices(), ownerId, note));
		const editor = async (notice: Notice, note?: string): Promise<void> =>
			redrawPanel(interaction, noticeEditor({ notice, ...(note === undefined ? {} : { note }) }, ownerId));

		switch (context.action) {
			case "new":
				if (interaction.isButton()) await interaction.showModal(noticeForm("create", [toneOf(first), ownerId]));
				return;

			case "create": {
				const now = Date.now();
				const startIn = typedLength(interaction, "start", "ضعها في");
				const keepFor = typedLength(interaction, "keep", "استمر في ذلك");
				const startsAt = startIn === null ? now : now + startIn;
				const notice = await postNotice(
					{
						...typed(interaction),
						tone: toneOf(first),
						...(startIn === null ? {} : { startsAt: isoAfter(now, startIn) }),
						endsAt: keepFor === null ? null : isoAfter(startsAt, keepFor),
					},
					ownerId,
					new Date(now),
				);
				await board(
					startIn === null
						? "الجميع يُخبرون عن ذلك بعد قيادتهم التالية، وعلى لوحة التحكم."
						: `الموعد، يرتفع ${relative(notice.publishedAt)}وكل شخص يُخبر بعد قيادةهم التالية من ذلك الحين.`,
				);
				return;
			}

			case "open":
				if (interaction.isStringSelectMenu()) await editor(await readNotice(interaction.values[0] ?? ""));
				return;

			case "edit":
				if (interaction.isButton()) {
					await interaction.showModal(noticeForm("save", [first, ownerId], await readNotice(first)));
				}
				return;

			case "save":
				await editor(await changeNotice(first, typed(interaction)), "Saved.");
				return;

			case "tone":
				await editor(await changeNotice(first, { tone: nextTone((await readNotice(first)).tone) }));
				return;

			case "again": {
				const waiting = isScheduled(await readNotice(first), new Date());
				await editor(
					await changeNotice(first, { notifyAgain: true }),
					waiting
						? "يتم إخبار الجميع بعد قيادتهم القادمة."
						: "الجميع يخبرون عن ذلك مرة أخرى بعد قيادتهم التالية.",
				);
				return;
			}

			case "start":
				if (interaction.isButton()) {
					await interaction.showModal(
						timeForm("start-save", [first, ownerId], { label: "ضعها في", placeholder: START_PLACEHOLDER }),
					);
				}
				return;

			case "start-save": {
				const now = Date.now();
				const startIn = typedLength(interaction, "time", "ضعها في");
				await editor(
					await changeNotice(
						first,
						startIn === null ? { notifyAgain: true } : { startsAt: isoAfter(now, startIn) },
						new Date(now),
					),
					startIn === null ? "يتم إخبار الجميع بعد قيادتهم القادمة." : "Moved.",
				);
				return;
			}

			case "end":
				if (interaction.isButton()) {
					const label = endLabel(isScheduled(await readNotice(first), new Date()));
					await interaction.showModal(timeForm("end-save", [first, ownerId], { label, placeholder: KEEP_PLACEHOLDER }));
				}
				return;

			case "end-save": {
				const now = Date.now();
				const current = await readNotice(first);
				const waiting = isScheduled(current, new Date(now));
				const keepFor = typedLength(interaction, "time", endLabel(waiting));
				const from = waiting ? Date.parse(current.publishedAt) : now;
				await editor(
					await changeNotice(first, { endsAt: keepFor === null ? null : isoAfter(from, keepFor) }, new Date(now)),
					keepFor === null ? "إنه يبقى حتى تتم إزاله." : "Saved.",
				);
				return;
			}

			case "remove":
			case "remove-no":
				await redrawPanel(
					interaction,
					noticeEditor({ notice: await readNotice(first), confirmingRemove: context.action === "remove" }, ownerId),
				);
				return;

			case "remove-yes":
				await removeNotice(first);
				await board("تم إزالتها، لا أحد يراها بعد الآن.");
				return;

			case "board":
				await board();
				return;
		}
	},
});
