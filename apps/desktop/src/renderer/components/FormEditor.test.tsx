import { afterEach, expect, test } from "bun:test";
import type { FormV1 } from "@quester-studio/schema";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { createFormEditorTab } from "@/lib/editorTabs.js";
import { FormEditor } from "./FormEditor.js";

const initialForm: FormV1 = {
	version: "v1",
	id: "contact",
	name: "Contact",
	inputs: [{ id: "input-1" }],
	fields: [{ id: "field-1", type: "string" }],
};

function FormEditorHarness() {
	const [form, setForm] = useState(initialForm);
	const tab = { ...createFormEditorTab(form), form, dirty: true };
	return (
		<FormEditor
			tab={tab}
			onChange={setForm}
			onSave={() => {}}
			canSave={false}
		/>
	);
}

afterEach(cleanup);

test("editable form input and field IDs stay focused while typing", async () => {
	const user = userEvent.setup();
	render(<FormEditorHarness />);

	await user.click(screen.getByRole("button", { name: "Inputs" }));
	const inputId = screen.getByDisplayValue("input-1");
	await user.clear(inputId);
	await user.type(inputId, "search_query");
	expect(inputId).toHaveValue("search_query");
	expect(document.activeElement).toBe(inputId);

	await user.click(screen.getByRole("button", { name: "Fields" }));
	const fieldId = screen.getByDisplayValue("field-1");
	await user.clear(fieldId);
	await user.type(fieldId, "result_value");
	expect(fieldId).toHaveValue("result_value");
	expect(document.activeElement).toBe(fieldId);
});
