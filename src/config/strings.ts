export const strings = {
	generic: {
		guildOnly: "يعمل هذا الأمر داخل السيرفر فقط.",
		profanity: "تحتوي رسالتك على كلمات ممنوعة هنا.",
	},

	economy: {
		noAccount: "ليس لديك حساب بعد. أنشئه عبر \`/economy create\`.",
		targetNoAccount: (tag: string): string => `لا يملك ${tag} حساباً اقتصادياً بعد.`,
		insufficientWallet: (needed: number): string => `تحتاج إلى **${needed.toLocaleString()}** إضافية في المحفظة.`,
		insufficientBank: (needed: number): string => `تحتاج إلى **${needed.toLocaleString()}** إضافية في البنك.`,
		amountPositive: "أدخل عدداً صحيحاً أكبر من صفر.",
		selfTarget: "لا يمكنك اختيار نفسك.",
		botTarget: "لا تملك البوتات حسابات اقتصادية.",
	},

	ticket: {
		created: "فتحنا تذكرتك بنجاح.",
		alreadyExists: "لديك تذكرة مفتوحة. أغلقها قبل فتح تذكرة أخرى.",
		noPermissions: "لا تملك الصلاحية لهذا الإجراء.",
		error: "حدث خطأ، حاول لاحقاً.",
		welcomeTitle: "أهلاً بك في دعم Eclipse. اشرح لنا المشكلة بالتفصيل.",
		welcomeDescription:
			"سيتابع فريق الدعم طلبك قريباً. شكراً لانتظارك.",
		closeLabel: "إغلاق",
		closeEmoji: "📪",
		lockLabel: "قفل",
		lockEmoji: "🔒",
		unlockLabel: "فتح القفل",
		unlockEmoji: "🔓",
		claimLabel: "استلام",
		claimEmoji: "👋",
		manageLabel: "الأعضاء",
		manageEmoji: "➕",
		manageMenuTitle: "اختر عضواً.",
		cannotAdd: "اختر عضواً غير صاحب التذكرة. لا يمكن إضافة البوتات.",
		closingTitle: "جارٍ إغلاق التذكرة…",
		closingDescription: "ستُغلق التذكرة خلال خمس ثوانٍ.",
		locked: "قُفلت التذكرة.",
		alreadyLocked: "التذكرة مقفلة بالفعل.",
		unlocked: "فُتح قفل التذكرة.",
		alreadyUnlocked: "التذكرة غير مقفلة.",
		claimed: "استلم التذكرة",
		alreadyClaimed: "سبق أن استلم التذكرة",
		transcriptMember: "العضو",
		transcriptClaimed: "المستلم",
		transcriptModerator: "المشرف",
		memberAdded: "أُضيف إلى التذكرة.",
		memberRemoved: "أُزيل من التذكرة.",
	},

	moderation: {
		hierarchyUser: "لا يمكنك اتخاذ إجراء بحق عضو رتبته مساوية لرتبتك أو أعلى منها.",
		hierarchyBot: "لا أستطيع اتخاذ إجراء بحق عضو رتبته مساوية لرتبتي أو أعلى منها.",
		notModeratable: "لا أستطيع الإشراف على هذا العضو.",
		selfTarget: "لا يمكنك استخدام هذا الأمر على نفسك.",
		botTarget: "لا يمكنك استخدام هذا الأمر عليّ.",
		memberNotFound: "العضو غير موجود في السيرفر.",
	},

	testPost: {
		note: (what: string, server: string): string =>
			`-# معاينة ${what} من لوحة **${server}**، يراها حسابك فقط. الرسالة التالية هي ما سيراه الأعضاء.`,
		what: {
			greeting: "رسالة الترحيب",
			goodbye: "رسالة المغادرة",
			birthday: "تهنئة عيد الميلاد",
			announcement: "إعلان",
			plain: "رسالة",
		},
		dmClosed:
			"تعذّر إرسال رسالة خاصة. اسمح بالرسائل الخاصة من أعضاء هذا السيرفر ثم حاول مجدداً.",
		notAMember: "لا يمكنك معاينة الرسالة لأنك لست عضواً في هذا السيرفر.",
	},

	verification: {
		alreadyVerified: "سبق التحقّق من حسابك هنا.",
		wrongCode: "الرمز غير صحيح. حاول من جديد.",
		success: "تم التحقق من حسابك بنجاح.",
	},

	site: {
		/** The landing page's own sentence, which a pasted link to the website unfurls with. */
		preview: (bot: string): string =>
			`أدِر مجتمعك مع ${bot}. اضبط الترحيب والمستويات والموسيقى وتذاكر الدعم من مكان واحد.`,
	},
} as const;
