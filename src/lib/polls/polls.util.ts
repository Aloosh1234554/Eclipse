import { type InteractionReplyOptions } from "discord.js";
import { UserFacingError } from "@core/errors";
import { ANSWER_SEPARATOR, POLL_LIMITS } from "@lib/polls/polls.constants";

/** A poll Discord itself runs, so the bot counts nothing and stores nothing. */

interface PollRequest {
	question: string;
	answers: string;
	hours: number | null;
	multiple: boolean | null;
}

export function parseAnswers(input: string): string[] {
	const answers = input
		.split(ANSWER_SEPARATOR)
		.map((answer) => answer.trim())
		.filter((answer) => answer !== "");
	const { minAnswers, maxAnswers, maxAnswer } = POLL_LIMITS;

	if (answers.length < minAnswers || answers.length > maxAnswers) {
		throw new UserFacingError(
			`أعطني ${String(minAnswers)} إلى ${String(maxAnswers)} الإجابات، منفصلة عن \`${ANSWER_SEPARATOR}\`مثل \`Yes ${ANSWER_SEPARATOR} No\`.`,
		);
	}

	const tooLong = answers.find((answer) => answer.length > maxAnswer);
	if (tooLong !== undefined) {
		throw new UserFacingError(`احتفظ بكل إجابة ${String(maxAnswer)} الشخصيات${tooLong}" هو أطول.`);
	}

	const seen = new Set(answers.map((answer) => answer.toLowerCase()));
	if (seen.size !== answers.length) throw new UserFacingError("كل إجابة يجب أن تكون مختلفة.");

	return answers;
}

export function pollMessage(request: PollRequest): InteractionReplyOptions {
	const question = request.question.trim();
	const { maxQuestion, minHours, maxHours, defaultHours } = POLL_LIMITS;

	if (question === "") throw new UserFacingError("اسأل سؤالًا للإستطلاع.");
	if (question.length > maxQuestion) {
		throw new UserFacingError(`أبق السؤال ${String(maxQuestion)} الشخصيات.`);
	}

	const hours = request.hours ?? defaultHours;
	if (!Number.isInteger(hours) || hours < minHours || hours > maxHours) {
		throw new UserFacingError(
			`استطلاع الرأي يمكن أن يبقى مفتوحا من ${String(minHours)} الساعة إلى ${String(maxHours)} الساعات (32 يوما).`,
		);
	}

	return {
		poll: {
			question: { text: question },
			answers: parseAnswers(request.answers).map((text) => ({ text })),
			duration: hours,
			allowMultiselect: request.multiple ?? false,
		},
		allowedMentions: { parse: [] },
	};
}
