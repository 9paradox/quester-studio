import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig, loadEnv, type Plugin, type PluginOption } from "vite";

const packageJson = JSON.parse(
	readFileSync(resolve(import.meta.dirname, "package.json"), "utf8"),
) as { version: string };

function webIndexPlugin(): Plugin {
	return {
		name: "quester-web-index",
		configureServer(server) {
			server.middlewares.use((req, _res, next) => {
				if (req.url === "/" || req.url?.startsWith("/index.html")) {
					req.url = "/index.web.html";
				}
				next();
			});
		},
	};
}

/** Vite SPA against @quester-studio/api — or in-memory mock when mode=mock. */
export default defineConfig(({ mode }) => {
	const env = loadEnv(mode, resolve(import.meta.dirname), ["VITE_"]);
	const useMock =
		mode === "mock" ||
		env.VITE_QUESTER_CLIENT === "mock" ||
		env.VITE_QUESTER_USE_MOCK === "1" ||
		env.VITE_QUESTER_USE_MOCK === "true";

	return {
		base: "/",
		root: resolve(import.meta.dirname, "src/renderer"),
		envDir: resolve(import.meta.dirname),
		plugins: [webIndexPlugin(), ...react(), ...tailwindcss()] as PluginOption[],
		resolve: {
			alias: {
				"@/lib/windowLifecycle.js": resolve(
					import.meta.dirname,
					"src/renderer/lib/windowLifecycle-web.ts",
				),
				"@": resolve(import.meta.dirname, "src/renderer"),
				"electrobun/view": resolve(
					import.meta.dirname,
					"src/renderer/lib/electrobun-web-stub.ts",
				),
			},
		},
		define: {
			"import.meta.env.VITE_APP_VERSION": JSON.stringify(packageJson.version),
			"import.meta.env.VITE_QUESTER_MODE": JSON.stringify("web"),
			"import.meta.env.VITE_QUESTER_CLIENT": JSON.stringify(
				useMock ? "mock" : "http",
			),
			"import.meta.env.VITE_QUESTER_USE_MOCK": JSON.stringify(
				useMock ? "1" : "",
			),
			"import.meta.env.VITE_QUESTER_API_URL": JSON.stringify(
				env.VITE_QUESTER_API_URL ||
					process.env.VITE_QUESTER_API_URL ||
					"http://127.0.0.1:8787",
			),
		},
		envPrefix: ["VITE_"],
		server: {
			host: "127.0.0.1",
			port: 5173,
			strictPort: true,
			fs: {
				allow: [
					resolve(import.meta.dirname),
					resolve(import.meta.dirname, "../.."),
				],
			},
		},
		build: {
			outDir: resolve(import.meta.dirname, "dist/renderer-web"),
			emptyOutDir: true,
			rollupOptions: {
				input: resolve(import.meta.dirname, "src/renderer/index.web.html"),
			},
		},
	};
});
