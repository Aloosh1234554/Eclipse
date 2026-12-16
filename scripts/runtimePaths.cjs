// Resolve only aliases defined by this project. The emitted tree mirrors src, not the tsconfig root.
const fs = require("node:fs");
const path = require("node:path");
const { readConfigFile, sys } = require("typescript");
const { config, error } = readConfigFile(path.resolve("tsconfig.json"), sys.readFile);
if (error) throw new Error(String(error.messageText));
const paths = Object.entries(config.compilerOptions.paths).filter(([, [target]]) => target.startsWith("./src/"));
const root = path.resolve("dist");
for (const file of fs.readdirSync(root, { recursive: true })) {
	if (!file.endsWith(".js")) continue;
	const full = path.join(root, file);
	const contents = fs.readFileSync(full, "utf8");
	const output = contents.replace(/\brequire\("(@[^"]+)"\)/g, (original, name) => {
		for (const [key, [pattern]] of paths) {
			const prefix = key.replace(/\*$/, "");
			if (key.endsWith("*") ? !name.startsWith(prefix) : name !== key) continue;
			const tail = pattern.slice("./src/".length).replace("*", name.slice(prefix.length)).replace(/\.ts$/, "");
			const target = path.resolve(root, tail);
			const rel = path.relative(path.dirname(full), target).split(path.sep).join("/");
			const spec = rel.startsWith("../") ? rel : "./" + (rel || "index");
			if (!require.resolve(target).startsWith(root + path.sep)) throw new Error("Invalid runtime import: " + name);
			return "require(" + JSON.stringify(spec) + ")";
		}
		return original;
	});
	if (output !== contents) fs.writeFileSync(full, output);
}
