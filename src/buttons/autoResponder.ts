import { PermissionFlagsBits } from "discord.js";
import { type ComponentInteraction, defineButton } from "@core/button";
import { UserFacingError } from "@core/errors";
import {
	addAutoResponder,
	AUTO_RESPONDER_PANEL_ID,
	autoResponderEditor,
	autoResponderHub,
	editAutoResponder,
	nextMatch,
	readAutoResponder,
	readAutoResponders,
	removeAutoResponder,
} from "@lib/autoResponders";
import { modalForm, redrawPanel } from "@lib/discord";
import { AUTO_RESPONDER_LIMITS, type AutoResponder } from "@testify/shared";

function responderForm(action: string, args: string[], responder?: AutoResponder): ReturnType<typeof modalForm> {
	return modalForm({
		id: AUTO_RESPONDER_PANEL_ID,
		action,
		args,
		title: responder === undefined ? "جهاز استجابة آلية جديد" : "Auto-responder",
		fields: [
			{
				id: "trigger",
				label: "الكلمات التي تجيبها",
				maxLength: AUTO_RESPONDER_LIMITS.maxTrigger,
				placeholder: "كيف أحصل على رتب",
				value: responder?.trigger ?? "",
			},
			{
				id: "reply",
				label: "ما يجيب",
				paragraph: true,
				maxLength: AUTO_RESPONDER_LIMITS.maxReply,
				placeholder: "اخترهم في الرتب.",
				value: responder?.reply ?? "",
			},
		],
	});
}

function typed(interaction: ComponentInteraction): { trigger: string; reply: string } {
	if (!interaction.isModalSubmit()) throw new UserFacingError("افتح الاستمارة مرة أخرى وملءها.");
	return {
		trigger: interaction.fields.getTextInputValue("trigger"),
		reply: interaction.fields.getTextInputValue("reply"),
	};
}

export default defineButton({
	id: AUTO_RESPONDER_PANEL_ID,
	ownerOnly: true,

	async run(interaction, context) {
		const guild = interaction.guild;
		if (guild === null) return;

		if (interaction.memberPermissions?.has(PermissionFlagsBits.ManageGuild) !== true) {
			throw new UserFacingError("تحتاج إلى إدارة السيرفر الإذن لتغيير الرد الآلي.");
		}

		const ownerId = interaction.user.id;
		const [id = ""] = context.args;
		const hub = async (note?: string): Promise<void> =>
			redrawPanel(interaction, autoResponderHub((await readAutoResponders(guild.id)).responders, ownerId, note));

		switch (context.action) {
			case "new":
				if (interaction.isButton()) await interaction.showModal(responderForm("create", [ownerId]));
				return;

			case "create": {
				const responder = await addAutoResponder(guild.id, { ...typed(interaction), match: "word" }, ownerId);
				await redrawPanel(
					interaction,
					autoResponderEditor({ responder, note: "إضافة، إنه يجيب من الآن فصاعداً." }, ownerId),
				);
				return;
			}

			case "open": {
				if (!interaction.isStringSelectMenu()) return;
				const responder = await readAutoResponder(guild.id, interaction.values[0] ?? "");
				await redrawPanel(interaction, autoResponderEditor({ responder }, ownerId));
				return;
			}

			case "edit":
				if (interaction.isButton()) {
					await interaction.showModal(responderForm("save", [id, ownerId], await readAutoResponder(guild.id, id)));
				}
				return;

			case "save": {
				const current = await readAutoResponder(guild.id, id);
				const responder = await editAutoResponder(
					guild.id,
					id,
					{ ...typed(interaction), match: current.match },
					ownerId,
				);
				await redrawPanel(interaction, autoResponderEditor({ responder, note: "-إنقاذ." }, ownerId));
				return;
			}

			case "match": {
				const current = await readAutoResponder(guild.id, id);
				const responder = await editAutoResponder(
					guild.id,
					id,
					{ ...current, match: nextMatch(current.match) },
					ownerId,
				);
				await redrawPanel(interaction, autoResponderEditor({ responder }, ownerId));
				return;
			}

			case "delete":
			case "delete-no":
				await redrawPanel(
					interaction,
					autoResponderEditor(
						{ responder: await readAutoResponder(guild.id, id), confirmingDelete: context.action === "delete" },
						ownerId,
					),
				);
				return;

			case "delete-yes":
				await removeAutoResponder(guild.id, id);
				await hub("تم حذفها، لم تعد تستجيب.");
				return;

			case "hub":
				await hub();
				return;
		}
	},
});
