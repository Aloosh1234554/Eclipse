import { painter } from "@core/terminal";
import { reportEgressIp } from "@lib/bot/egressIp.util";
import { BootReport } from "@lib/bot/startup.util";
import { resetServiceHealth, serviceChecks } from "@lib/infra/serviceHealth.util";

const plain = painter(false);

function capture(): { report: BootReport; lines: string[] } {
	const lines: string[] = [];
	return { report: new BootReport((line) => lines.push(line), plain), lines };
}

afterEach(() => {
	jest.restoreAllMocks();
	resetServiceHealth();
});

describe("the container startup egress address", () => {
	it("prints a single public IPv4 and keeps this diagnostic out of public service health", async () => {
		const fetch = jest.spyOn(globalThis, "fetch").mockResolvedValue(new Response("1.2.3.4\n"));
		const { report, lines } = capture();
		await reportEgressIp(report);

		expect(lines).toHaveLength(1);
		expect(lines[0]).toContain("ECLIPSE_EGRESS_IPV4=1.2.3.4");
		expect(serviceChecks()).toEqual([]);
		expect(fetch).toHaveBeenCalledTimes(1);
		expect(fetch).toHaveBeenCalledWith("https://api.ipify.org/", {
			method: "GET",
			redirect: "error",
			signal: expect.any(AbortSignal),
		});
	});

	it.each([
		"10.0.1.2",
		"127.0.0.1",
		"169.254.1.1",
		"100.64.0.1",
		"192.168.1.4",
		"172.30.0.2",
		"198.51.100.12",
		"224.0.0.1",
		"::1",
		"1.2.3.4\nforged",
		"x".repeat(33),
		"",
	])("rejects an unusable address or an invalid body (%s) and tries the other provider", async (invalid) => {
		const fetch = jest
			.spyOn(globalThis, "fetch")
			.mockResolvedValueOnce(new Response(invalid))
			.mockResolvedValueOnce(new Response("5.6.7.8\r\n"));
		const { report, lines } = capture();
		await reportEgressIp(report);
		expect(lines).toHaveLength(1);
		expect(lines[0]).toMatch(/ECLIPSE_EGRESS_IPV4=5\.6\.7\.8$/);
		expect(fetch.mock.calls[1]?.[0]).toBe("https://checkip.amazonaws.com/");
	});

	it("continues after timeout and HTTP failure without exposing either provider's error text", async () => {
		jest
			.spyOn(globalThis, "fetch")
			.mockRejectedValueOnce(new Error("timeout with private details"))
			.mockResolvedValueOnce(new Response("private details", { status: 503 }));
		const { report, lines } = capture();
		await expect(reportEgressIp(report)).resolves.toBeUndefined();
		expect(lines).toHaveLength(1);
		expect(lines[0]).toContain("ECLIPSE_EGRESS_IPV4 unavailable");
		expect(lines[0]).not.toContain("private details");
		expect(serviceChecks()).toEqual([]);
	});
});
