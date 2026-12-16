import { type ProblemKind, type DownloadProblem } from "@lib/music/music.types";

/** What a dying downloader said, sorted into the few answers that change what the player should do next. */

const PATTERNS: { kind: ProblemKind; pattern: RegExp; advice: string }[] = [
	{
		kind: "bot-check",
		pattern: /sign in to confirm|not a bot/i,
		advice: "طلب يوتيوب من هذا المضيف أن يثبت أنه ليس بوت، لذلك لن يسلم الصوت.",
	},
	{
		// YouTube's own wording, passed through by yt-dlp, when it stops trusting the session a request came with.
		kind: "session",
		pattern: /page needs to be reloaded/i,
		advice: "لم يُسلم \"يوتيوب\" الصوت الآن - فقد توقفت عن الثقة في جلسة هذا المضيف.",
	},
	{
		kind: "drm",
		pattern: /DRM protected/i,
		advice: "هذه المسرحية محمية بموجب الـ DRM، لذا لا يمكن لأي بوت تشغيلها حاول تحميل آخر لنفس الأغنية.",
	},
	{
		kind: "unavailable",
		pattern: /video unavailable|private video|removed by the uploader|not available in your country|members-only/i,
		advice: "هذا الفيديو غير متوفر - خاصة، تم إزالتها، أو محظورة حيث يتم استضافة البوت.",
	},
	{
		kind: "forbidden",
		pattern: /HTTP Error 403|403: Forbidden/i,
		advice:
			"رفضت يوتيوب التنزيل `npm run music:setup` على المضيف.",
	},
	{
		// yt-dlp's wording when a fragmented stream's pieces cannot be written, which no retry can change.
		kind: "disk",
		pattern: /unable to open for writing|permission denied|no space left on device|read-only file system/i,
		advice: "لم يتمكن البوت من حفظ التنزيل على مضيفه - المجلد المؤقت للنظام ممتلئ أو غير قابل للكتابة.",
	},
];

/** The service answered about this one track, which is neither a fault on its side nor worth trying elsewhere. */
export function aboutTheTrack(problem: DownloadProblem | null): boolean {
	return problem?.kind === "unavailable" || problem?.kind === "drm";
}

export function classifyProblem(message: string): DownloadProblem | null {
	const match = PATTERNS.find(({ pattern }) => pattern.test(message));

	return match === undefined ? null : { kind: match.kind, advice: match.advice };
}
