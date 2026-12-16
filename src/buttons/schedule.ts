import { PermissionFlagsBits } from "discord.js";
import { type ComponentInteraction, defineButton } from "@core/button";
import { UserFacingError } from "@core/errors";
import { modalForm, pickedChannelId, redrawPanel } from "@lib/discord";
import {
	changeSchedule,
	nextRepeat,
	postIn,
	readSchedule,
	readSchedules,
	removeSchedule,
	SCHEDULE_PANEL_ID,
	scheduleEditor,
	scheduleHub,
} from "@lib/scheduledMessages";
import { SCHEDULE_LIMITS } from "@testify/shared";

function typed(interaction: ComponentInteraction, field: string): string {
	if (!interaction.isModalSubmit()) throw new UserFacingError("افتح الاستمارة مرة أخرى وملءها.");
	return interaction.fields.getTextInputValue(field);
}

export default defineButton({
	id: SCHEDULE_PANEL_ID,
	ownerOnly: true,

	async run(interaction, context) {
		const guild = interaction.guild;
		if (guild === null) return;

		if (interaction.memberPermissions?.has(PermissionFlagsBits.ManageGuild) !== true) {
			throw new UserFacingError("تحتاج إلى إدارة السيرفر الإذن لتغيير الرسائل المجدولة.");
		}

		const ownerId = interaction.user.id;
		const [id = ""] = context.args;
		const editor = async (note?: string, confirmingDelete = false): Promise<void> =>
			redrawPanel(
				interaction,
				scheduleEditor(
					{
						schedule: await readSchedule(guild, id),
						...(note === undefined ? {} : { note }),
						confirmingDelete,
					},
					ownerId,
				),
			);

		switch (context.action) {
			case "open": {
				if (!interaction.isStringSelectMenu()) return;
				const schedule = await readSchedule(guild, interaction.values[0] ?? "");
				await redrawPanel(interaction, scheduleEditor({ schedule }, ownerId));
				return;
			}

			case "time":
				if (interaction.isButton()) {
					await interaction.showModal(
						modalForm({
							id: SCHEDULE_PANEL_ID,
							action: "save-time",
							args: [id, ownerId],
							title: "متى يجب نشرها",
							fields: [{ id: "in", label: "كم من الوقت بعد الآن", placeholder: "30m, 2h or 3d" }],
						}),
					);
				}
				return;

			case "save-time":
				await changeSchedule(guild, id, { nextAt: postIn(typed(interaction, "in")) }, ownerId);
				await editor("Moved.");
				return;

			case "edit":
				if (interaction.isButton()) {
					await interaction.showModal(
						modalForm({
							id: SCHEDULE_PANEL_ID,
							action: "save-message",
							args: [id, ownerId],
							title: "رسالة مخططة",
							fields: [
								{
									id: "message",
									label: "ما الذي يجب نشر",
									paragraph: true,
									maxLength: SCHEDULE_LIMITS.maxMessage,
									value: (await readSchedule(guild, id)).message,
								},
							],
						}),
					);
				}
				return;

			case "save-message":
				await changeSchedule(guild, id, { message: typed(interaction, "message") }, ownerId);
				await editor("Saved.");
				return;

			case "repeat": {
				const current = await readSchedule(guild, id);
				await changeSchedule(guild, id, { repeat: nextRepeat(current.repeat) }, ownerId);
				await editor();
				return;
			}

			case "channel": {
				const channelId = await pickedChannelId(interaction, guild);
				if (channelId === null) return;
				await changeSchedule(guild, id, { channelId }, ownerId);
				await editor(`سوف يُنشر في <#${channelId}>.`);
				return;
			}

			case "delete":
			case "delete-no":
				await editor(undefined, context.action === "delete");
				return;

			case "delete-yes":
				await removeSchedule(guild, id);
				await redrawPanel(
					interaction,
					scheduleHub((await readSchedules(guild)).messages, ownerId, "تم حذفها، لن يتم نشرها."),
				);
				return;

			case "hub":
				await redrawPanel(interaction, scheduleHub((await readSchedules(guild)).messages, ownerId));
				return;
		}
	},
});
