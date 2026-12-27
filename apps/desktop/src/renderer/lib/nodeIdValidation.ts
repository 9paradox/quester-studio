import type { FlowNodeV1 } from "@quester-studio/schema";

const NODE_ID_PATTERN = /^[A-Za-z_][A-Za-z0-9_-]*$/;

export function nodeIdValidationError(
	id: string,
	nodes: readonly FlowNodeV1[],
	currentId: string,
): string | null {
	if (!id) return "Node ID is required.";
	if (!NODE_ID_PATTERN.test(id)) {
		return "Use a letter or underscore first, then letters, numbers, underscores, or hyphens.";
	}
	if (nodes.some((node) => node.id === id && node.id !== currentId)) {
		return "This node ID is already in use in the flow.";
	}
	return null;
}
