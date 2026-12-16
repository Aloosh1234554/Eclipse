import { type AuditEvent } from "@testify/shared";

/** How the Discord panel names each audit event, so a select reads as English rather than gateway constants. */

export const AUDIT_EVENT_LABELS: Record<AuditEvent, { label: string; describes: string }> = {
	messageDelete: { label: "حُذفت رسالة", describes: "Someone's message was removed" },
	messageUpdate: { label: "عُدّلت رسالة", describes: "A message was changed" },
	channelCreate: { label: "أُنشئت قناة", describes: "A new channel appeared" },
	channelDelete: { label: "حُذفت قناة", describes: "A channel was removed" },
	channelUpdate: { label: "قناة تحديث", describes: "A channel was renamed or reconfigured" },
	roleCreate: { label: "أُنشئت رتبة", describes: "A new role was added" },
	roleDelete: { label: "حُذفت رتبة", describes: "A role was removed" },
	roleUpdate: { label: "الرتبة المحدث", describes: "A role's name, colour or permissions changed" },
	memberJoin: { label: "انضم عضو", describes: "شخص ما انضم إلى السيرفر" },
	memberLeave: { label: "غادر عضو", describes: "شخص ما غادر أو تم إزالة" },
	memberUpdate: { label: "عضو تحديث", describes: "تغيير الاسم اللقب أو الرتب" },
	banAdd: { label: "حُظر عضو", describes: "شخص ما تم حظره" },
	banRemove: { label: "رُفع حظر عضو", describes: "A ban was lifted" },
	emojiUpdate: { label: "لقد تغيرت الايموجي", describes: "تم إضافة أو إزالة إموجيزي السيرفر" },
	guildUpdate: { label: "المحطة المحدثة", describes: "تغيير إعدادات السيرفر" },
	inviteUpdate: { label: "تغيرت الدعوات", describes: "تم إنشاء دعوة أو حذفها" },
	threadUpdate: { label: "أشرطة تغيرت", describes: "A thread was created, archived or deleted" },
	voiceUpdate: { label: "النشاط الصوتي", describes: "الأعضاء الذين ينضمون إلى قنوات الصوت أو يغادرونها" },
};
