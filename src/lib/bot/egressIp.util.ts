import { BlockList, isIPv4 } from "node:net";
import { isUint8Array } from "node:util/types";
import { type BootReport } from "@lib/bot/startup.util";
import { fetchRaw } from "@lib/infra/http.util";

// Only a validated address can enter the startup log. Ignore local, shared, documentation and reserved ranges.
const nonPublic = new BlockList();
for (const [network, prefix] of [
	["0.0.0.0", 8],
	["10.0.0.0", 8],
	["100.64.0.0", 10],
	["127.0.0.0", 8],
	["169.254.0.0", 16],
	["172.16.0.0", 12],
	["192.0.0.0", 24],
	["192.0.2.0", 24],
	["192.88.99.0", 24],
	["192.168.0.0", 16],
	["198.18.0.0", 15],
	["198.51.100.0", 24],
	["203.0.113.0", 24],
	["224.0.0.0", 3],
] as const) {
	nonPublic.addSubnet(network, prefix);
}

async function readAddress(url: string): Promise<string | null> {
	const response = await fetchRaw("Egress IP", url, { recorded: false, timeoutMs: 2500, redirect: "error" });
	const reader = response.body?.getReader();
	if (!reader) return null;
	let text = "";
	try {
		for (;;) {
			const chunk = await reader.read();
			if (chunk.done) break;
			const bytes: unknown = chunk.value;
			if (!isUint8Array(bytes) || text.length + bytes.byteLength > 32) return null;
			text += Buffer.from(bytes).toString("latin1");
		}
	} finally {
		await reader.cancel().catch(() => undefined);
	}
	const ip = text.trim();
	return isIPv4(ip) && !nonPublic.check(ip) ? ip : null;
}

/** The container opts in. No credentials, database host or Discord identifiers are sent to either provider. */
export async function reportEgressIp(report: BootReport): Promise<void> {
	for (const url of ["https://api.ipify.org/", "https://checkip.amazonaws.com/"]) {
		const ip = await readAddress(url).catch(() => null);
		if (ip) {
			report.note("done", "Network", `ECLIPSE_EGRESS_IPV4=${ip}`);
			return;
		}
	}
	report.note("warning", "Network", "ECLIPSE_EGRESS_IPV4 unavailable — تعذّر تحديد عنوان الخروج. سيستمر التشغيل.");
}
