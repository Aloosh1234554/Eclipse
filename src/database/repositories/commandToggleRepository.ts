import { CommandToggleConfig, type CommandToggles } from "@database/models/commandToggles.schema";
import { ReadCache } from "@database/readCache.util";
import { type CardDesign, cardDesignSchema, DEFAULT_CARD_DESIGN } from "@testify/shared";

const designs = new ReadCache<CardDesign>();

export function getCardDesign(guildId: string | null): Promise<CardDesign> {
	if (!guildId) return Promise.resolve(DEFAULT_CARD_DESIGN);
	return designs.read(guildId, async () => {
		const stored = await CommandToggleConfig.findOne({ guildId }, { cardDesign: 1 }).lean<CommandToggles>().exec();
		const parsed = cardDesignSchema.safeParse(stored?.cardDesign);
		return parsed.success ? parsed.data : DEFAULT_CARD_DESIGN;
	});
}

export async function saveCardDesign(guildId: string, cardDesign: CardDesign, updatedBy: string | null): Promise<void> {
	try {
		await CommandToggleConfig.findOneAndUpdate(
			{ guildId },
			{ $set: { cardDesign, updatedBy } },
			{ upsert: true, runValidators: true, setDefaultsOnInsert: true },
		).exec();
	} finally {
		designs.forget(guildId);
	}
}

/** Which commands are switched off, cached like the prefix and forgotten on every write. */

/** The bot-wide row's key. A Discord id is 17-20 digits, so this cannot collide with a real guild. */
export const GLOBAL_SCOPE = "GLOBAL";

const cache = new ReadCache<string[]>();

async function read(scope: string): Promise<string[]> {
	return cache.read(scope, async () => {
		const record = await CommandToggleConfig.findOne({ guildId: scope }).lean<CommandToggles>().exec();
		return record?.disabled ?? [];
	});
}

export async function disabledGlobally(): Promise<string[]> {
	return read(GLOBAL_SCOPE);
}

export async function disabledInGuild(guildId: string): Promise<string[]> {
	return read(guildId);
}

/** Replaces the whole list, because the control is a set of switches whose value *is* the list. */
export async function setDisabled(scope: string, disabled: string[], updatedBy: string | null): Promise<string[]> {
	const unique = [...new Set(disabled)];

	try {
		await CommandToggleConfig.findOneAndUpdate(
			{ guildId: scope },
			{ $set: { disabled: unique, updatedBy } },
			{ upsert: true, returnDocument: "after", lean: true, setDefaultsOnInsert: true },
		).exec();
	} finally {
		cache.forget(scope);
	}
	return unique;
}

export async function purgeCommandToggles(guildId: string): Promise<void> {
	await CommandToggleConfig.deleteMany({ guildId }).exec();
	cache.forget(guildId);
	designs.forget(guildId);
}
