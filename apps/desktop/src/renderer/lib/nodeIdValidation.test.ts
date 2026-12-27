import { describe, expect, test } from "bun:test";
import type { FlowNodeV1 } from "@quester-studio/schema";
import { nodeIdValidationError } from "./nodeIdValidation.js";

const nodes: FlowNodeV1[] = [
	{ id: "start", type: "start", data: {} },
	{ id: "http-1", type: "http", data: {} },
];

describe("nodeIdValidationError", () => {
	test("accepts valid unique IDs", () => {
		expect(nodeIdValidationError("login_2", nodes, "http-1")).toBeNull();
	});

	test("rejects IDs unsafe for template paths and duplicate IDs", () => {
		expect(nodeIdValidationError("bad.id", nodes, "http-1")).toContain(
			"letters, numbers",
		);
		expect(nodeIdValidationError("start", nodes, "http-1")).toContain(
			"already in use",
		);
	});
});
