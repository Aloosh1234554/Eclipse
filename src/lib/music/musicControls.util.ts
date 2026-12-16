import { UserFacingError } from "@core/errors";
import { type LoopMode } from "@lib/music/music.types";
import { requireVolumeControl } from "@lib/music/musicActions.util";
import { currentTrack, shuffleUpcoming } from "@lib/music/musicQueue.util";
import { type MusicSession } from "@lib/music/musicSession.util";

/** The player's controls, each returning the line the panel shows, so `/music` and the buttons answer alike. */

export function pausePlayer(session: MusicSession): string {
	if (!session.pause()) throw new UserFacingError("لا شيء يُلعب.");
	return "Paused.";
}

export function resumePlayer(session: MusicSession): string {
	if (!session.resume()) throw new UserFacingError("لا شيء يتوقف.");
	return "Resumed.";
}

export function skipTrack(session: MusicSession): string {
	const track = currentTrack(session.queue);
	if (track === null) throw new UserFacingError("لا شيء يُلعب.");

	session.skip();
	return `Skipped **${track.title}**.`;
}

export function stopPlayer(session: MusicSession): string {
	session.stop();
	return "Stopped.";
}

export function loopPlayer(session: MusicSession, mode: LoopMode): string {
	session.setLoop(mode);
	return `حلقة محددة إلى **${mode}**.`;
}

export function shufflePlayer(session: MusicSession): string {
	session.queue = shuffleUpcoming(session.queue);
	return "لقد أزعجت بقية الصف.";
}

export function setPlayerVolume(session: MusicSession, percent: number): string {
	requireVolumeControl(session);
	return `الحجم المحدد إلى **${String(session.setVolume(percent))}%**يستغرق الأمر لحظة لتصبح فعالة.`;
}
