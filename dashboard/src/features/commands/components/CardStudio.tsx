import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { CARD_SCENES, type CardDesign, cardDesignSchema, DEFAULT_CARD_DESIGN } from "@testify/shared";
import { Orbit, Palette } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/primitives";
import { api } from "@/lib/api";
import "./cardStudio.css";

export function CardStudio({ guildId }: { guildId: string }): React.JSX.Element {
	const { i18n } = useTranslation();
	const ar = i18n.resolvedLanguage === "ar";
	const [open, setOpen] = useState(false);
	const path = "/guilds/" + guildId + "/commands/cards";
	const key = ["eclipse-card-design", guildId];
	const client = useQueryClient();
	const saved = useQuery({ queryKey: key, queryFn: () => api.get<CardDesign>(path), enabled: open });
	const [draft, setDraft] = useState<CardDesign | null>(null);
	const write = useMutation({
		mutationFn: (value: CardDesign) => api.put<CardDesign>(path, value),
		onSuccess: (value) => {
			client.setQueryData(key, value);
			setDraft(null);
		},
	});
	const design = draft ?? saved.data ?? DEFAULT_CARD_DESIGN;
	const update = (patch: Partial<CardDesign>) => {
		write.reset();
		setDraft({ ...design, ...patch });
	};
	const scenes = ar
		? { totality: "مدار إكليبس", nebula: "السديم", night: "الليل" }
		: { totality: "Eclipse orbit", nebula: "Nebula", night: "Night" };
	const valid = cardDesignSchema.safeParse(design).success;
	return (
		<section className="card-studio">
			<button type="button" className="studio-open" aria-expanded={open} onClick={() => setOpen(!open)}>
				<Palette size={20} />
				{ar ? "تصميم بطاقات السيرفر" : "Server card design"}
				<span>{open ? "−" : "+"}</span>
			</button>
			{open && (
				<div className="studio-body">
					{saved.isPending ? (
						<p role="status">{ar ? "جاري تحميل التصميم…" : "Loading…"}</p>
					) : saved.isError ? (
						<Button onClick={() => void saved.refetch()}>
							{ar ? "تعذّر التحميل، أعد المحاولة" : "Retry loading design"}
						</Button>
					) : (
						<>
							<p>
								{ar
									? "معاينة تجريبية لبطاقة الرتبة. يطبّق الحفظ المظهر على بطاقات السيرفر الجديدة، وتبقى خلفية الترحيب المرفوعة إذا عندك واحدة."
									: "Sample rank preview. Saving applies to new cards on this server. Uploaded welcome images take priority."}
							</p>
							<div
								className={"sky-preview " + design.scene + " " + design.side}
								dir="ltr"
								role="img"
								aria-label={ar ? "معاينة بطاقة الرتبة" : "Sample rank card"}
							>
								<div className="sky-preview-content">
									<strong>
										<Orbit color={design.accent} size="3.2cqw" />
										{design.signature || "ECLIPSE"}
									</strong>
									<div className="sky-member" style={{ borderColor: design.accent }}>
										A
									</div>
									<b>Abo Ali</b>
									<span>{ar ? "المستوى 28" : "Level 28"}</span>
									<div className="sky-bars">
										<i
											style={{
												background: "linear-gradient(90deg,#8551ef," + design.accent + " 52%,#e4d6ff 81%,#ffd19d)",
											}}
										/>
									</div>
									<small>740 / 1,000 XP · 74%</small>
								</div>
								<div className="sky-number">
									{ar ? "الترتيب" : "Rank"}
									<b>#1</b>
								</div>
							</div>
							<fieldset disabled={write.isPending}>
								<label>
									{ar ? "الخلفية" : "Background"}
									<select
										value={design.scene}
										onChange={(e) => update({ scene: cardDesignSchema.shape.scene.parse(e.target.value) })}
									>
										{CARD_SCENES.map((k) => (
											<option value={k} key={k}>
												{scenes[k]}
											</option>
										))}
									</select>
								</label>
								<label>
									{ar ? "موضع الأفتار" : "Avatar side"}
									<select
										value={design.side}
										onChange={(e) => update({ side: e.target.value === "right" ? "right" : "left" })}
									>
										<option value="left">{ar ? "يسار" : "Left"}</option>
										<option value="right">{ar ? "يمين" : "Right"}</option>
									</select>
								</label>
								<label>
									{ar ? "توقيع البطاقة" : "Card signature"}
									<input
										type="text"
										dir="auto"
										maxLength={28}
										value={design.signature}
										onChange={(e) => update({ signature: e.target.value })}
									/>
								</label>
								<label>
									{ar ? "لون الإطار" : "Accent colour"}
									<input type="color" value={design.accent} onChange={(e) => update({ accent: e.target.value })} />
								</label>
							</fieldset>
							<div className="studio-actions">
								<Button
									disabled={!draft || !valid || write.isPending}
									onClick={() => write.mutate(cardDesignSchema.parse(design))}
								>
									{ar ? "حفظ التصميم" : "Save design"}
								</Button>
								<Button
									disabled={write.isPending}
									variant="secondary"
									onClick={() => {
										write.reset();
										setDraft(null);
									}}
								>
									{ar ? "إلغاء التغييرات" : "Discard changes"}
								</Button>
								<Button disabled={write.isPending} variant="secondary" onClick={() => update(DEFAULT_CARD_DESIGN)}>
									{ar ? "التصميم الأصلي" : "Default design"}
								</Button>
								{write.isSuccess && !draft && <span role="status">{ar ? "انحفظ التصميم" : "Design saved"}</span>}
								{write.isError && (
									<span role="alert">{ar ? "ما انحفظ التصميم. جرّب مرة ثانية." : "Save failed. Please retry."}</span>
								)}
								{!valid && <span role="alert">{ar ? "راجع التوقيع واللون." : "Check the signature and colour."}</span>}
							</div>
						</>
					)}
				</div>
			)}
		</section>
	);
}
