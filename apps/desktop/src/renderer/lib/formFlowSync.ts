import type { FlowV1, FormV1 } from "@quester-studio/schema";

export function syncFormEditsToFlow(
	flow: FlowV1,
	before: FormV1,
	after: FormV1,
): FlowV1 {
	const previousIds = new Set((before.inputs ?? []).map((input) => input.id));
	const nextIds = new Set((after.inputs ?? []).map((input) => input.id));
	const removedIds = [...previousIds].filter((id) => !nextIds.has(id));
	const addedIds = [...nextIds].filter((id) => !previousIds.has(id));
	const removedId = removedIds[0];
	const addedId = addedIds[0];
	const renamedInput =
		removedIds.length === 1 && addedIds.length === 1 && removedId && addedId
			? { from: removedId, to: addedId }
			: null;
	let changed = false;

	const nodes = flow.nodes.map((node) => {
		if (node.type !== "form" || node.data.formId !== before.id) return node;

		const data = { ...node.data };
		const label = data.label;
		if (
			typeof after.name === "string" &&
			(label === before.name || label === before.id) &&
			label !== after.name
		) {
			data.label = after.name;
		}

		if (renamedInput) {
			const bindings =
				data.bindings &&
				typeof data.bindings === "object" &&
				!Array.isArray(data.bindings)
					? { ...(data.bindings as Record<string, unknown>) }
					: null;
			if (
				bindings &&
				Object.hasOwn(bindings, renamedInput.from) &&
				!Object.hasOwn(bindings, renamedInput.to)
			) {
				bindings[renamedInput.to] = bindings[renamedInput.from];
				delete bindings[renamedInput.from];
				data.bindings = bindings;
			}
		}

		if (
			data.label === node.data.label &&
			data.bindings === node.data.bindings
		) {
			return node;
		}
		changed = true;
		return { ...node, data };
	});

	return changed ? { ...flow, nodes } : flow;
}

export function updateFormIdInFlow(
	flow: FlowV1,
	oldFormId: string,
	newFormId: string,
	oldName: string,
	newName: string,
): FlowV1 {
	let changed = false;
	const nodes = flow.nodes.map((node) => {
		if (node.type !== "form" || node.data.formId !== oldFormId) return node;
		const data: typeof node.data = { ...node.data, formId: newFormId };
		if (node.data.label === oldName || node.data.label === oldFormId) {
			data.label = newName;
		}
		if (data.formId === node.data.formId && data.label === node.data.label) {
			return node;
		}
		changed = true;
		return { ...node, data };
	});
	return changed ? { ...flow, nodes } : flow;
}
