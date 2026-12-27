import { describe, expect, test } from "bun:test";
import type { FlowV1, FormV1 } from "@quester-studio/schema";
import { syncFormEditsToFlow, updateFormIdInFlow } from "./formFlowSync.js";

const form: FormV1 = {
	version: "v1",
	id: "login",
	name: "Login",
	inputs: [{ id: "user" }],
	fields: [],
};

const flow: FlowV1 = {
	version: "v1",
	id: "main",
	nodes: [
		{
			id: "prompt",
			type: "form",
			data: {
				formId: "login",
				label: "Login",
				bindings: { user: "{{input.name}}" },
			},
		},
		{
			id: "custom",
			type: "form",
			data: { formId: "login", label: "Custom prompt" },
		},
	],
	edges: [],
};

describe("syncFormEditsToFlow", () => {
	test("updates bindings and generated labels for an edited form", () => {
		const next = syncFormEditsToFlow(flow, form, {
			...form,
			name: "Sign in",
			inputs: [{ id: "username" }],
		});
		expect(next.nodes[0]?.data).toEqual({
			formId: "login",
			label: "Sign in",
			bindings: { username: "{{input.name}}" },
		});
		expect(next.nodes[1]?.data.label).toBe("Custom prompt");
	});

	test("does not rewrite bindings when an input is removed", () => {
		const next = syncFormEditsToFlow(flow, form, {
			...form,
			inputs: [],
		});
		expect(next.nodes[0]?.data.bindings).toEqual({ user: "{{input.name}}" });
	});
});

test("updates references to a renamed form without replacing custom labels", () => {
	const next = updateFormIdInFlow(
		flow,
		"login",
		"auth",
		"Login",
		"Authentication",
	);
	expect(next.nodes[0]?.data).toMatchObject({
		formId: "auth",
		label: "Authentication",
	});
	expect(next.nodes[1]?.data).toMatchObject({
		formId: "auth",
		label: "Custom prompt",
	});
});
