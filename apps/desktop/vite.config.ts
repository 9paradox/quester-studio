import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig, type PluginOption } from "vite";

const packageJson = JSON.parse(
	readFileSync(resolve(import.meta.dirname, "package.json"), "utf8"),
) as { version: string };

export default defineConfig({
	base: "./",
	root: resolve(import.meta.dirname, "src/renderer"),
	// Both plugins return Plugin[]; spread into one list. Cast aligns types when Bun
	// installs multiple hashed copies of the same vite version (astro vs desktop peers).
	plugins: [...react(), ...tailwindcss()] as PluginOption[],
	define: {
		"import.meta.env.VITE_APP_VERSION": JSON.stringify(packageJson.version),
	},
	resolve: {
		alias: {
			"@": resolve(import.meta.dirname, "src/renderer"),
			"electrobun/view": resolve(
				import.meta.dirname,
				".hutch/devkit/api/browser/index.ts",
			),
		},
	},
	server: {
		host: "127.0.0.1",
		port: 5173,
		strictPort: true,
		fs: {
			allow: [resolve(import.meta.dirname)],
		},
	},
	build: {
		outDir: resolve(import.meta.dirname, "dist/renderer"),
		emptyOutDir: true,
	},
});
