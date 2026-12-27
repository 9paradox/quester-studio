import { afterEach, describe, expect, test } from "bun:test";
import { applyTheme } from "./theme.js";

const matchMediaDescriptor = Object.getOwnPropertyDescriptor(
	window,
	"matchMedia",
);

describe("applyTheme", () => {
	afterEach(() => {
		document.documentElement.classList.remove("dark", "light");
		if (matchMediaDescriptor) {
			Object.defineProperty(window, "matchMedia", matchMediaDescriptor);
		} else {
			Reflect.deleteProperty(window, "matchMedia");
		}
	});

	test("sets an explicit light class for light mode", () => {
		document.documentElement.classList.add("dark");

		applyTheme("light");

		expect(document.documentElement.classList.contains("light")).toBe(true);
		expect(document.documentElement.classList.contains("dark")).toBe(false);
	});

	test("uses the system light preference", () => {
		Object.defineProperty(window, "matchMedia", {
			configurable: true,
			value: () => ({ matches: false }),
		});

		applyTheme("system");

		expect(document.documentElement.classList.contains("light")).toBe(true);
		expect(document.documentElement.classList.contains("dark")).toBe(false);
	});

	test("uses the system dark preference", () => {
		Object.defineProperty(window, "matchMedia", {
			configurable: true,
			value: () => ({ matches: true }),
		});

		applyTheme("system");

		expect(document.documentElement.classList.contains("dark")).toBe(true);
		expect(document.documentElement.classList.contains("light")).toBe(false);
	});

	test("sets an explicit dark class for dark mode", () => {
		document.documentElement.classList.add("light");

		applyTheme("dark");

		expect(document.documentElement.classList.contains("dark")).toBe(true);
		expect(document.documentElement.classList.contains("light")).toBe(false);
	});
});
