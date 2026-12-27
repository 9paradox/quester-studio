import { afterEach, expect, test } from "bun:test";
import type { FormAwaitEvent } from "@quester-studio/api-contract";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useQuesterStore } from "@/stores/quester-store.js";
import { FormAwaitDialog } from "./FormAwaitDialog.js";

const passwordPrompt: FormAwaitEvent = {
	runId: "run-1",
	flowId: "login",
	nodeId: "prompt",
	formId: "credentials",
	form: {
		version: "v1",
		id: "credentials",
		name: "Credentials",
		fields: [{ id: "password", type: "password", required: true }],
	},
	resolved: {
		fields: [
			{
				id: "password",
				type: "password",
				required: true,
				readonly: false,
				value: "secret",
			},
		],
	},
};

afterEach(() => {
	cleanup();
	useQuesterStore.setState({ pendingFormAwait: null });
});

test("password fields can be shown and hidden in the run prompt", async () => {
	const user = userEvent.setup();
	useQuesterStore.setState({ pendingFormAwait: passwordPrompt });
	render(<FormAwaitDialog />);

	const password = await screen.findByDisplayValue("secret");
	const toggle = screen.getByRole("button", { name: "Show password" });
	expect(password.parentElement).toContainElement(toggle);
	expect(password).toHaveAttribute("type", "password");
	await user.click(toggle);
	await waitFor(() => expect(password).toHaveAttribute("type", "text"));
	expect(password).toHaveValue("secret");

	await user.click(screen.getByRole("button", { name: "Hide password" }));
	expect(password).toHaveAttribute("type", "password");
});
