import {
	type BuiltinNodeType,
	builtinNodeTypes,
	DELAY_MS_CEILING,
	type FlowNodeV1,
	FOREACH_MAX_CONCURRENCY,
	FOREACH_MAX_ITEMS_CEILING,
	NOTE_FONT_SIZE_DEFAULT,
	NOTE_FONT_SIZE_MAX,
	NOTE_FONT_SIZE_MIN,
} from "@quester-studio/schema";
import type { ReactNode } from "react";
import { useEffect, useState } from "react";
import { useShallow } from "zustand/react/shallow";
import {
	AssertChecksEditor,
	normalizeAssertChecks,
} from "@/components/AssertChecksEditor.js";
import { CodeEditor } from "@/components/CodeEditor.js";
import { ForeachItemsField } from "@/components/ForeachItemsField.js";
import { HeadersEditor } from "@/components/HeadersEditor.js";
import { JmesPathField } from "@/components/JmesPathField.js";
import { JmesPathMapEditor } from "@/components/JmesPathMapEditor.js";
import { JsonDraftField } from "@/components/JsonDraftField.js";
import { NodeHelpDialog } from "@/components/NodeHelpDialog.js";
import { SwitchCasesEditor } from "@/components/SwitchCasesEditor.js";
import { TemplateField } from "@/components/TemplateField.js";
import { TemplateMapEditor } from "@/components/TemplateMapEditor.js";
import { FieldHint } from "@/components/Typography.js";
import { Input } from "@/components/ui/input.js";
import { Label } from "@/components/ui/label.js";
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@/components/ui/select.js";
import { Separator } from "@/components/ui/separator.js";
import { Textarea } from "@/components/ui/textarea.js";
import {
	bodyTypeOption,
	HTTP_BODY_TYPE_OPTIONS,
	type HttpBodyType,
	headersForBodyType,
	inferBodyType,
} from "@/lib/httpBodyType.js";
import { getNodePresentation } from "@/lib/nodeCatalog.js";
import { getNodeFieldErrors } from "@/lib/nodeFieldErrors.js";
import { nodeIdValidationError } from "@/lib/nodeIdValidation.js";
import { getQuesterClient } from "@/lib/quester-client.js";
import { loopKeysForNode } from "@/lib/templates.js";
import { cn } from "@/lib/utils.js";
import { useQuesterStore } from "@/stores/quester-store.js";
import { selectActiveFlowTab } from "@/stores/selectors.js";

type NodeInspectorProps = {
	node: FlowNodeV1;
	onUpdate: (data: Record<string, unknown>) => void;
};

const HTTP_METHODS = [
	"GET",
	"POST",
	"PUT",
	"PATCH",
	"DELETE",
	"HEAD",
	"OPTIONS",
] as const;

function isBuiltinType(type: string): type is BuiltinNodeType {
	return (builtinNodeTypes as readonly string[]).includes(type);
}

function parseRunInputJson(text: string): unknown {
	try {
		return JSON.parse(text) as unknown;
	} catch {
		return {};
	}
}

export function NodeInspector({ node, onUpdate }: NodeInspectorProps) {
	const data = node.data as Record<string, unknown>;
	const flowTab = useQuesterStore(selectActiveFlowTab);
	const inputJson = useQuesterStore((s) => s.inputJson);
	const setInputJson = useQuesterStore((s) => s.setInputJson);
	const renameNode = useQuesterStore((s) => s.renameNode);
	const flows = useQuesterStore((s) => s.flows);
	const forms = useQuesterStore((s) => s.forms);
	const workspacePath = useQuesterStore((s) => s.workspacePath);
	const formDefinition = useQuesterStore((s) => {
		if (node.type !== "form") return null;
		const formId = String(
			(node.data as { formId?: string } | undefined)?.formId ?? "",
		);
		if (!formId) return null;
		const tab = s.openTabs.find(
			(t) => t.kind === "form" && t.formId === formId,
		);
		return tab?.kind === "form" ? tab.form : null;
	});
	const [loadedFormDefinition, setLoadedFormDefinition] =
		useState<typeof formDefinition>(null);
	const formId = String(
		(node.data as { formId?: string } | undefined)?.formId ?? "",
	);

	useEffect(() => {
		setLoadedFormDefinition(null);
		if (node.type !== "form" || !formId || !workspacePath || formDefinition)
			return;
		let cancelled = false;
		void getQuesterClient()
			.loadForm(formId, workspacePath)
			.then((form) => {
				if (!cancelled) setLoadedFormDefinition(form);
			})
			.catch(() => {
				// The inspector remains usable with a free-form binding map if loading fails.
			});
		return () => {
			cancelled = true;
		};
	}, [node.type, formId, workspacePath, formDefinition]);
	const effectiveFormDefinition = formDefinition ?? loadedFormDefinition;
	const loopKeys = useQuesterStore(
		useShallow((s) => {
			const tab = selectActiveFlowTab(s);
			if (!tab) return [] as string[];
			return loopKeysForNode(tab.flow.nodes, s.selectedNodeId);
		}),
	);
	const fieldErrors = getNodeFieldErrors(node.type, data);
	const [nodeIdDraft, setNodeIdDraft] = useState(node.id);
	const [nodeIdError, setNodeIdError] = useState<string | null>(null);

	useEffect(() => {
		setNodeIdDraft(node.id);
		setNodeIdError(null);
	}, [node.id]);

	const setField = (key: string, value: unknown) => {
		onUpdate({ ...data, [key]: value });
	};
	const validateNodeIdDraft = (value: string) =>
		nodeIdValidationError(value, flowTab?.flow.nodes ?? [], node.id);
	const commitNodeId = () => {
		const error = validateNodeIdDraft(nodeIdDraft);
		setNodeIdError(error);
		if (error || nodeIdDraft === node.id) return;
		const renameError = renameNode(node.id, nodeIdDraft);
		if (renameError) setNodeIdError(renameError);
	};

	const headers =
		data.headers &&
		typeof data.headers === "object" &&
		!Array.isArray(data.headers)
			? (data.headers as Record<string, string>)
			: {};

	const contentTypeHeader = Object.entries(headers).find(
		([k]) => k.toLowerCase() === "content-type",
	)?.[1];
	const bodyType = inferBodyType(contentTypeHeader);
	const bodyOption = bodyTypeOption(bodyType);

	const presentation = isBuiltinType(node.type)
		? getNodePresentation(node.type)
		: null;
	const Icon = presentation?.icon;

	return (
		<div className="flex flex-col gap-4">
			<div className="flex flex-col gap-1.5">
				<Label htmlFor="inspector-node-id" className="text-xs">
					Node ID
				</Label>
				<Input
					id="inspector-node-id"
					value={nodeIdDraft}
					onChange={(event) => {
						setNodeIdDraft(event.target.value);
						setNodeIdError(validateNodeIdDraft(event.target.value));
					}}
					onBlur={commitNodeId}
					onKeyDown={(event) => {
						if (event.key === "Enter") event.currentTarget.blur();
					}}
					aria-invalid={Boolean(nodeIdError)}
					className="font-mono"
				/>
				{nodeIdError ? (
					<p className="text-xs text-destructive">{nodeIdError}</p>
				) : (
					<p className="text-xs text-muted-foreground">
						Used in references such as{" "}
						<code className="font-mono text-3xs">{"{{nodes.id}}"}</code>.
					</p>
				)}
			</div>
			<div className="flex items-start gap-2">
				{Icon ? (
					<span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-md bg-muted">
						<Icon className="size-4" />
					</span>
				) : null}
				<div className="min-w-0 flex-1">
					<div className="text-sm font-medium">
						{presentation?.label ?? node.type}
					</div>
					{presentation ? (
						<FieldHint>{presentation.description}</FieldHint>
					) : null}
					<div className="mt-0.5 font-mono text-3xs text-muted-foreground">
						{node.id}
					</div>
				</div>
				{isBuiltinType(node.type) ? <NodeHelpDialog type={node.type} /> : null}
			</div>

			<InspectorField label="Label" htmlFor="inspector-label">
				<Input
					id="inspector-label"
					value={String(data.label ?? "")}
					onChange={(e) => setField("label", e.target.value)}
				/>
			</InspectorField>

			{node.type === "input" ? (
				<>
					<Separator />
					<InspectorField
						label="Run input (JSON)"
						htmlFor="inspector-input-run-input"
						hint={
							<>
								Saved on this input node as{" "}
								<code className="font-mono text-3xs">data.value</code> and
								passed when you click Run. Reference fields as{" "}
								<code className="font-mono text-3xs">{"{{input.*}}"}</code> in
								later nodes.
							</>
						}
					>
						<JsonDraftField
							id="inspector-input-run-input"
							key={`${node.id}-run-input`}
							value={parseRunInputJson(inputJson)}
							onCommit={(next) => {
								setInputJson(JSON.stringify(next, null, 2));
								useQuesterStore.setState({ inputError: null });
							}}
							minHeight="12rem"
							placeholder={'{\n  "key": "value"\n}'}
						/>
					</InspectorField>
				</>
			) : null}

			{node.type === "http" ? (
				<>
					<InspectorField label="Method" htmlFor="inspector-http-method">
						<Select
							value={String(data.method ?? "GET")}
							onValueChange={(v) => v && setField("method", v)}
						>
							<SelectTrigger id="inspector-http-method" className="w-full">
								<SelectValue />
							</SelectTrigger>
							<SelectContent>
								{HTTP_METHODS.map((m) => (
									<SelectItem key={m} value={m}>
										{m}
									</SelectItem>
								))}
							</SelectContent>
						</Select>
					</InspectorField>
					<InspectorField
						label="URL"
						htmlFor="inspector-http-url"
						hint={
							<>
								Supports templates like{" "}
								<code className="font-mono text-3xs">
									{"{{env.API_BASE}}/path"}
								</code>
							</>
						}
					>
						<TemplateField
							id="inspector-http-url"
							value={String(data.url ?? "")}
							onChange={(url) => setField("url", url)}
							placeholder="{{env.API_BASE}}/path"
						/>
					</InspectorField>
					<InspectorField label="Headers">
						<HeadersEditor
							key={node.id}
							headers={headers}
							onChange={(next) => setField("headers", next)}
						/>
					</InspectorField>
					<InspectorField
						label="Inherited auth"
						htmlFor="inspector-http-skip-inherited-auth"
						hint="Bearer / basic / API key helpers apply to later HTTP hops. Skip this request only — later hops still inherit."
					>
						<Select
							value={data.skipInheritedAuth ? "skip" : "apply"}
							onValueChange={(v) =>
								v && setField("skipInheritedAuth", v === "skip")
							}
						>
							<SelectTrigger
								id="inspector-http-skip-inherited-auth"
								className="w-full"
							>
								<SelectValue />
							</SelectTrigger>
							<SelectContent>
								<SelectItem value="apply">Apply (default)</SelectItem>
								<SelectItem value="skip">Skip on this request</SelectItem>
							</SelectContent>
						</Select>
					</InspectorField>
					<InspectorField
						label="Body"
						htmlFor="inspector-http-body"
						hint="String body with templates. Omitted for GET/HEAD at send time."
						action={
							<Select
								value={bodyType}
								onValueChange={(v) => {
									if (!v) return;
									onUpdate({
										...data,
										headers: headersForBodyType(headers, v as HttpBodyType),
									});
								}}
							>
								<SelectTrigger
									size="sm"
									className="h-6 w-[5.5rem] text-2xs"
									aria-label="Body content type"
								>
									<SelectValue>{bodyOption.label}</SelectValue>
								</SelectTrigger>
								<SelectContent align="end">
									{HTTP_BODY_TYPE_OPTIONS.map((opt) => (
										<SelectItem key={opt.id} value={opt.id}>
											{opt.label}
										</SelectItem>
									))}
								</SelectContent>
							</Select>
						}
					>
						<CodeEditor
							id="inspector-http-body"
							value={
								typeof data.body === "string"
									? data.body
									: data.body === undefined
										? ""
										: JSON.stringify(data.body, null, 2)
							}
							onChange={(body) => setField("body", body)}
							language={bodyType}
							variant="document"
							lint={false}
							formatOnBlur={bodyType === "json"}
							minHeight="10rem"
							placeholder={bodyOption.placeholder}
						/>
					</InspectorField>
				</>
			) : null}

			{node.type === "bearer" ? (
				<InspectorField
					label="Token"
					htmlFor="inspector-bearer-token"
					hint={
						<>
							Prefer{" "}
							<code className="font-mono text-3xs">
								{"{{secrets.API_TOKEN}}"}
							</code>
							. Applied as Authorization on later HTTP nodes.
						</>
					}
				>
					<TemplateField
						id="inspector-bearer-token"
						value={String(data.token ?? "")}
						onChange={(token) => setField("token", token)}
						placeholder="{{secrets.API_TOKEN}}"
					/>
				</InspectorField>
			) : null}

			{node.type === "basicAuth" ? (
				<>
					<InspectorField label="Username" htmlFor="inspector-basic-username">
						<TemplateField
							id="inspector-basic-username"
							value={String(data.username ?? "")}
							onChange={(username) => setField("username", username)}
							placeholder="{{secrets.username}}"
						/>
					</InspectorField>
					<InspectorField
						label="Password"
						htmlFor="inspector-basic-password"
						hint="Not stored on node output. Use a secrets template."
					>
						<TemplateField
							id="inspector-basic-password"
							value={String(data.password ?? "")}
							onChange={(password) => setField("password", password)}
							placeholder="{{secrets.password}}"
						/>
					</InspectorField>
				</>
			) : null}

			{node.type === "apiKey" ? (
				<>
					<InspectorField label="Send in" htmlFor="inspector-apikey-in">
						<Select
							value={String(data.in ?? "header")}
							onValueChange={(v) => v && setField("in", v)}
						>
							<SelectTrigger id="inspector-apikey-in" className="w-full">
								<SelectValue />
							</SelectTrigger>
							<SelectContent>
								<SelectItem value="header">Header</SelectItem>
								<SelectItem value="query">Query</SelectItem>
							</SelectContent>
						</Select>
					</InspectorField>
					<InspectorField label="Name" htmlFor="inspector-apikey-name">
						<TemplateField
							id="inspector-apikey-name"
							value={String(data.name ?? "")}
							onChange={(name) => setField("name", name)}
							placeholder="X-Api-Key"
						/>
					</InspectorField>
					<InspectorField
						label="Value"
						htmlFor="inspector-apikey-value"
						hint="Not echoed on node output."
					>
						<TemplateField
							id="inspector-apikey-value"
							value={String(data.value ?? "")}
							onChange={(value) => setField("value", value)}
							placeholder="{{secrets.API_TOKEN}}"
						/>
					</InspectorField>
				</>
			) : null}

			{node.type === "template" ? (
				<>
					<InspectorField
						label="Mode"
						htmlFor="inspector-template-mode"
						hint="eta (default) runs Eta JS in-process. safe is {{…}} interpolation only and rejects Eta tags."
					>
						<Select
							value={String(data.mode ?? "eta")}
							onValueChange={(mode) => mode && setField("mode", mode)}
						>
							<SelectTrigger id="inspector-template-mode" className="w-full">
								<SelectValue />
							</SelectTrigger>
							<SelectContent>
								<SelectItem value="eta">eta — Eta + {"{{…}}"}</SelectItem>
								<SelectItem value="safe">safe — {"{{…}}"} only</SelectItem>
							</SelectContent>
						</Select>
					</InspectorField>
					<InspectorField
						label="Template"
						htmlFor="inspector-template-template"
						error={fieldErrors.template}
						hint={
							(data.mode ?? "eta") === "safe" ? (
								<>
									Interpolation only:{" "}
									<code className="font-mono text-3xs">{"{{input.*}}"}</code>,{" "}
									<code className="font-mono text-3xs">{"{{nodes.id}}"}</code>,{" "}
									<code className="font-mono text-3xs">{"{{env.*}}"}</code>
									{loopKeys.includes("item") ? (
										<>
											, <code className="font-mono text-3xs">{"{{item}}"}</code>
											,{" "}
											<code className="font-mono text-3xs">{"{{index}}"}</code>
										</>
									) : null}
								</>
							) : (
								<>
									Use{" "}
									<code className="font-mono text-3xs">{"{{input.*}}"}</code>,{" "}
									<code className="font-mono text-3xs">{"{{nodes.id}}"}</code>,{" "}
									<code className="font-mono text-3xs">{"{{env.*}}"}</code>
									{loopKeys.includes("item") ? (
										<>
											, <code className="font-mono text-3xs">{"{{item}}"}</code>
											/<code className="font-mono text-3xs">{"{{index}}"}</code>
										</>
									) : null}
									, or Eta{" "}
									<code className="font-mono text-3xs">{"<%= it.* %>"}</code>{" "}
									(in-process JS — see{" "}
									<a
										href="https://github.com/9paradox/quester-studio/blob/main/SECURITY.md"
										target="_blank"
										rel="noopener noreferrer"
										className="underline underline-offset-2 hover:text-foreground"
									>
										SECURITY.md
									</a>
									)
								</>
							)
						}
					>
						<TemplateField
							id="inspector-template-template"
							value={String(data.template ?? "")}
							onChange={(template) => setField("template", template)}
							multiline
							rows={8}
							placeholder="{{input}}"
							completionMode={
								(data.mode ?? "eta") === "safe" ? "template" : "template+eta"
							}
							className={cn(
								fieldErrors.template &&
									"rounded-md ring-2 ring-destructive/30 border-destructive",
							)}
						/>
					</InspectorField>
				</>
			) : null}

			{node.type === "if" ? (
				<>
					<InspectorField
						label="Condition"
						htmlFor="inspector-if-condition"
						hint='Optional templated truthy string. Combined with checks using AND when both are set. Truthy unless "", "0", or "false".'
					>
						<TemplateField
							id="inspector-if-condition"
							value={String(data.condition ?? "")}
							onChange={(condition) => {
								const hasChecks =
									Array.isArray(data.checks) && data.checks.length > 0;
								if (condition === "") {
									onUpdate({
										...data,
										condition: hasChecks ? undefined : "true",
									});
									return;
								}
								setField("condition", condition);
							}}
							placeholder="{{input.active}}"
						/>
					</InspectorField>
					<InspectorField
						label="Checks"
						hint="Optional JMESPath checks on the previous output (same operators as assert). All must pass."
					>
						<AssertChecksEditor
							checks={data.checks}
							minChecks={0}
							onChange={(checks) => {
								onUpdate({
									...data,
									checks: checks.length > 0 ? checks : undefined,
									condition:
										checks.length === 0 &&
										(data.condition === undefined || data.condition === "")
											? "true"
											: data.condition,
								});
							}}
						/>
					</InspectorField>
				</>
			) : null}

			{node.type === "delay" ? (
				<>
					<InspectorField
						label="Milliseconds"
						htmlFor="inspector-delay-ms"
						hint={`Base sleep duration before the next node runs (max ${DELAY_MS_CEILING} ms).`}
					>
						<Input
							id="inspector-delay-ms"
							type="number"
							min={0}
							max={DELAY_MS_CEILING}
							value={String(data.ms ?? 0)}
							onChange={(e) =>
								setField(
									"ms",
									Math.min(
										DELAY_MS_CEILING,
										Math.max(0, Number(e.target.value) || 0),
									),
								)
							}
						/>
					</InspectorField>
					<InspectorField
						label="Jitter (ms)"
						htmlFor="inspector-delay-jitter-ms"
						hint={`Optional random extra delay from 0 up to this value (max ${DELAY_MS_CEILING}).`}
					>
						<Input
							id="inspector-delay-jitter-ms"
							type="number"
							min={0}
							max={DELAY_MS_CEILING}
							value={String(data.jitterMs ?? 0)}
							onChange={(e) =>
								setField(
									"jitterMs",
									Math.min(
										DELAY_MS_CEILING,
										Math.max(0, Number(e.target.value) || 0),
									),
								)
							}
						/>
					</InspectorField>
				</>
			) : null}

			{node.type === "foreach" ? (
				<>
					<InspectorField
						label="Items"
						hint="JMESPath on previous output, or a {{…}} template that resolves to a JSON array. Assist switches when {{ appears."
					>
						<ForeachItemsField
							value={String(data.items ?? "items")}
							onChange={(items) => setField("items", items)}
							placeholder="body.users"
						/>
					</InspectorField>
					<InspectorField
						label="Item variable"
						htmlFor="inspector-foreach-item-var"
						hint='Template scope name (default "item"). Use {{item}} / {{index}} in the body.'
					>
						<Input
							id="inspector-foreach-item-var"
							value={String(data.itemVar ?? "item")}
							onChange={(e) => setField("itemVar", e.target.value)}
						/>
					</InspectorField>
					<InspectorField
						label="Max items"
						htmlFor="inspector-foreach-max-items"
						hint={`Cap iteration count (default 100, max ${FOREACH_MAX_ITEMS_CEILING}).`}
					>
						<Input
							id="inspector-foreach-max-items"
							type="number"
							min={1}
							max={FOREACH_MAX_ITEMS_CEILING}
							value={String(data.maxItems ?? 100)}
							onChange={(e) =>
								setField(
									"maxItems",
									Math.min(
										FOREACH_MAX_ITEMS_CEILING,
										Math.max(1, Number(e.target.value) || 100),
									),
								)
							}
						/>
					</InspectorField>
					<InspectorField
						label="Concurrency"
						htmlFor="inspector-foreach-concurrency"
						hint={`Parallel body iterations (max ${FOREACH_MAX_CONCURRENCY}). Leave empty for sequential.`}
					>
						<Input
							id="inspector-foreach-concurrency"
							type="number"
							min={1}
							max={FOREACH_MAX_CONCURRENCY}
							value={
								data.concurrency === undefined ? "" : String(data.concurrency)
							}
							onChange={(e) => {
								const raw = e.target.value.trim();
								if (raw === "") {
									const { concurrency: _omit, ...rest } = data;
									onUpdate(rest);
									return;
								}
								setField(
									"concurrency",
									Math.min(
										FOREACH_MAX_CONCURRENCY,
										Math.max(1, Number(raw) || 1),
									),
								);
							}}
							placeholder="1"
						/>
					</InspectorField>
				</>
			) : null}

			{node.type === "try" ? (
				<p className="text-xs text-muted-foreground">
					Framed exception boundary. Drag body nodes into the frame and wire{" "}
					<span className="font-mono">entry → body → exit</span>. Outer handles:{" "}
					<span className="font-mono">success</span> /{" "}
					<span className="font-mono">failed</span>. Soft branching uses{" "}
					<span className="font-mono">if</span>.
				</p>
			) : null}

			{node.type === "subflow" ? (
				<>
					<InspectorField
						label="Target flow"
						hint="Flow in this workspace (without .flow.json)."
					>
						{flows.length > 0 ? (
							<div className="flex flex-col gap-2">
								<Select
									value={(() => {
										const current = String(data.flowId ?? "");
										if (!current) return undefined;
										return flows.some((f) => f.id === current)
											? current
											: "__custom__";
									})()}
									onValueChange={(flowId) => {
										if (typeof flowId !== "string" || !flowId) return;
										if (flowId === "__custom__") {
											const current = String(data.flowId ?? "");
											const known = flows.some((f) => f.id === current);
											setField("flowId", known ? "" : current);
											return;
										}
										setField("flowId", flowId);
									}}
								>
									<SelectTrigger className="w-full">
										<SelectValue placeholder="Select a flow…" />
									</SelectTrigger>
									<SelectContent>
										{flows.map((f) => (
											<SelectItem key={f.id} value={f.id}>
												{f.name === f.id ? f.id : `${f.name} (${f.id})`}
											</SelectItem>
										))}
										<SelectItem value="__custom__">Custom…</SelectItem>
									</SelectContent>
								</Select>
								{(() => {
									const current = String(data.flowId ?? "");
									const known = flows.some((f) => f.id === current);
									if (known && current) return null;
									return (
										<Input
											value={current}
											onChange={(e) => setField("flowId", e.target.value)}
											placeholder="echo-subflow"
											className="font-mono"
										/>
									);
								})()}
							</div>
						) : (
							<Input
								value={String(data.flowId ?? "")}
								onChange={(e) => setField("flowId", e.target.value)}
								placeholder="echo-subflow"
								className="font-mono"
							/>
						)}
					</InspectorField>
					<InspectorField
						label="Input"
						hint="Key → template string passed as subflow run input."
					>
						<TemplateMapEditor
							value={(data.input as Record<string, unknown> | undefined) ?? {}}
							onChange={(input) => setField("input", input)}
							valuePlaceholder="{{nodes.login.token}}"
						/>
					</InspectorField>
				</>
			) : null}

			{node.type === "form" ? (
				<>
					<InspectorField
						label="Form"
						hint="Workspace form id (without .form.json)."
						error={fieldErrors.formId}
					>
						{forms.length > 0 ? (
							<div className="flex flex-col gap-2">
								<Select
									value={(() => {
										const current = String(data.formId ?? "");
										if (!current) return undefined;
										return forms.some((f) => f.id === current)
											? current
											: "__custom__";
									})()}
									onValueChange={(formId) => {
										if (typeof formId !== "string" || !formId) return;
										if (formId === "__custom__") {
											const current = String(data.formId ?? "");
											const known = forms.some((f) => f.id === current);
											setField("formId", known ? "" : current);
											return;
										}
										setField("formId", formId);
									}}
								>
									<SelectTrigger className="w-full">
										<SelectValue placeholder="Select a form…" />
									</SelectTrigger>
									<SelectContent>
										{forms.map((f) => (
											<SelectItem key={f.id} value={f.id}>
												{f.name === f.id ? f.id : `${f.name} (${f.id})`}
											</SelectItem>
										))}
										<SelectItem value="__custom__">Custom…</SelectItem>
									</SelectContent>
								</Select>
								{(() => {
									const current = String(data.formId ?? "");
									const known = forms.some((f) => f.id === current);
									if (known && current) return null;
									return (
										<Input
											value={current}
											onChange={(e) => setField("formId", e.target.value)}
											placeholder="my-form-id"
											className="font-mono"
										/>
									);
								})()}
							</div>
						) : (
							<Input
								value={String(data.formId ?? "")}
								onChange={(e) => setField("formId", e.target.value)}
								placeholder="product-search"
								className="font-mono"
							/>
						)}
					</InspectorField>
					<InspectorField
						label="Bindings"
						hint={
							effectiveFormDefinition?.inputs &&
							effectiveFormDefinition.inputs.length > 0
								? "Map form input ids → templates for this flow (available as {{form.*}} in the form file)."
								: "Optional inputId → template map. Declare reusable inputs in the form editor to get a guided list."
						}
					>
						{effectiveFormDefinition?.inputs &&
						effectiveFormDefinition.inputs.length > 0 ? (
							<div className="flex flex-col gap-2">
								{effectiveFormDefinition.inputs.map((input) => {
									const bindings =
										(data.bindings as Record<string, unknown> | undefined) ??
										{};
									const raw = bindings[input.id];
									const text =
										raw == null
											? ""
											: typeof raw === "string"
												? raw
												: JSON.stringify(raw);
									return (
										<div key={input.id} className="flex flex-col gap-1">
											<Label className="text-xs text-muted-foreground">
												{input.label ?? input.id}
												{input.required ? " *" : ""}
												<span className="ml-1 font-mono text-3xs opacity-70">
													{input.id}
												</span>
											</Label>
											<TemplateField
												value={text}
												onChange={(value) => {
													const prev =
														(data.bindings as
															| Record<string, unknown>
															| undefined) ?? {};
													const next = { ...prev };
													if (value === "") {
														delete next[input.id];
													} else {
														next[input.id] = value;
													}
													onUpdate({
														...data,
														bindings:
															Object.keys(next).length > 0 ? next : undefined,
													});
												}}
												placeholder={`{{nodes.…}} → form.${input.id}`}
											/>
										</div>
									);
								})}
							</div>
						) : (
							<TemplateMapEditor
								value={
									(data.bindings as Record<string, unknown> | undefined) ?? {}
								}
								onChange={(bindings) => {
									onUpdate({
										...data,
										bindings:
											Object.keys(bindings).length > 0 ? bindings : undefined,
									});
								}}
								valuePlaceholder="{{nodes.search.body.products}}"
								keyPlaceholder="inputId"
							/>
						)}
					</InspectorField>
					<InspectorField
						label="Prefill overrides"
						hint="Optional field id → value map (overrides field defaults after bindings)."
					>
						<TemplateMapEditor
							value={(data.value as Record<string, unknown> | undefined) ?? {}}
							onChange={(value) => setField("value", value)}
							valuePlaceholder="{{input.name}}"
						/>
					</InspectorField>
				</>
			) : null}

			{node.type === "switch" ? (
				<>
					<InspectorField
						label="Expression"
						htmlFor="inspector-switch-expression"
						hint="Optional templated value to match against cases. Used when set; otherwise path is used."
					>
						<TemplateField
							id="inspector-switch-expression"
							value={String(data.expression ?? "")}
							onChange={(expression) => {
								if (expression === "") {
									const { expression: _omit, ...rest } = data;
									onUpdate(rest);
									return;
								}
								setField("expression", expression);
							}}
							placeholder="{{input.status}}"
						/>
					</InspectorField>
					<InspectorField
						label="Path"
						htmlFor="inspector-switch-path"
						hint="Optional JMESPath on previous output. Used when expression is empty."
					>
						<JmesPathField
							id="inspector-switch-path"
							value={String(data.path ?? "")}
							onChange={(path) => {
								if (path === "") {
									const { path: _omit, ...rest } = data;
									onUpdate(rest);
									return;
								}
								setField("path", path);
							}}
							placeholder="status"
						/>
					</InspectorField>
					<InspectorField
						label="Cases"
						hint="Each case matches the resolved expression/path value and exposes a named out handle on the node. Canvas ports update as you add or edit cases."
					>
						<SwitchCasesEditor
							cases={data.cases}
							onChange={(cases) => setField("cases", cases)}
						/>
					</InspectorField>
					<InspectorField
						label="Default handle"
						htmlFor="inspector-switch-default-handle"
						hint='Handle when no case matches. Defaults to "default".'
					>
						<Input
							id="inspector-switch-default-handle"
							value={String(data.defaultHandle ?? "default")}
							onChange={(e) => setField("defaultHandle", e.target.value)}
						/>
					</InspectorField>
				</>
			) : null}

			{node.type === "extract" ? (
				<InspectorField
					label="Expression"
					htmlFor="inspector-extract-expression"
					hint="JMESPath against the previous node output."
				>
					<JmesPathField
						id="inspector-extract-expression"
						value={String(data.expression ?? "")}
						onChange={(expression) => setField("expression", expression)}
						placeholder="body.id"
					/>
				</InspectorField>
			) : null}

			{node.type === "set" ? (
				<InspectorField
					label="Variables"
					hint="Key → string, number, or boolean. Strings are templated."
				>
					<TemplateMapEditor
						value={
							(data.variables as Record<string, unknown> | undefined) ?? {}
						}
						onChange={(variables) => setField("variables", variables)}
						coerceScalars
						valuePlaceholder="{{env.API_BASE}}"
					/>
				</InspectorField>
			) : null}

			{node.type === "assert" ? (
				<InspectorField
					label="Checks"
					hint="JMESPath path + operator (eq, gte, contains, …). Legacy equals still works."
				>
					<AssertChecksEditor
						checks={normalizeAssertChecks(data.checks)}
						onChange={(checks) => setField("checks", checks)}
					/>
				</InspectorField>
			) : null}

			{node.type === "transform" ? (
				<InspectorField
					label="Map"
					hint="Key → JMESPath expression on previous output."
				>
					<JmesPathMapEditor
						value={(data.map as Record<string, unknown> | undefined) ?? {}}
						onChange={(map) => setField("map", map)}
					/>
				</InspectorField>
			) : null}

			{node.type === "merge" ? (
				<InspectorField
					label="Sources"
					htmlFor="inspector-merge-sources"
					hint='JSON array of "previous", "input", "vars", or a node id.'
				>
					<JsonDraftField
						id="inspector-merge-sources"
						value={data.sources ?? ["previous"]}
						onCommit={(sources) => setField("sources", sources)}
						minHeight="5rem"
					/>
				</InspectorField>
			) : null}

			{node.type === "json" ? (
				<InspectorField
					label="Expression"
					htmlFor="inspector-json-expression"
					hint="Optional JMESPath on previous output. Leave empty to pass through."
				>
					<JmesPathField
						id="inspector-json-expression"
						value={String(data.expression ?? "")}
						onChange={(expression) => setField("expression", expression)}
						placeholder="body"
					/>
				</InspectorField>
			) : null}

			{node.type === "inspect" || node.type === "preview" ? (
				<InspectorField
					label="Expression"
					htmlFor={`inspector-${node.type}-expression`}
					hint="Optional JMESPath on previous output. Leave empty to preview full input."
				>
					<JmesPathField
						id={`inspector-${node.type}-expression`}
						value={String(data.expression ?? "")}
						onChange={(expression) => setField("expression", expression)}
						placeholder="body"
					/>
				</InspectorField>
			) : null}

			{node.type === "log" ? (
				<InspectorField
					label="Message"
					htmlFor="inspector-log-message"
					hint="Templated string written to the run log."
				>
					<TemplateField
						id="inspector-log-message"
						value={String(data.message ?? "")}
						onChange={(message) => setField("message", message)}
						placeholder="status={{input.status}}"
					/>
				</InspectorField>
			) : null}

			{node.type === "note" ? (
				<>
					<InspectorField
						label="Text"
						htmlFor="inspector-note-text"
						hint="Plain text shown on the canvas sticky. Notes are not executed."
					>
						<Textarea
							id="inspector-note-text"
							value={String(data.text ?? "")}
							onChange={(e) => setField("text", e.target.value)}
							placeholder="Add a note…"
							rows={8}
							className="min-h-[120px] font-sans text-sm"
						/>
					</InspectorField>
					<InspectorField
						label="Font size"
						htmlFor="inspector-note-font-size"
						hint={`Body size in pixels (${NOTE_FONT_SIZE_MIN}–${NOTE_FONT_SIZE_MAX}).`}
					>
						<Input
							id="inspector-note-font-size"
							type="number"
							min={NOTE_FONT_SIZE_MIN}
							max={NOTE_FONT_SIZE_MAX}
							value={String(data.fontSize ?? NOTE_FONT_SIZE_DEFAULT)}
							onChange={(e) =>
								setField(
									"fontSize",
									Math.min(
										NOTE_FONT_SIZE_MAX,
										Math.max(
											NOTE_FONT_SIZE_MIN,
											Math.round(
												Number(e.target.value) || NOTE_FONT_SIZE_DEFAULT,
											),
										),
									),
								)
							}
						/>
					</InspectorField>
				</>
			) : null}

			{node.type === "output" ? (
				<InspectorField
					label="Map (optional)"
					hint="Key → template string. Clear all rows for passthrough of previous output."
				>
					<TemplateMapEditor
						value={(data.map as Record<string, unknown> | undefined) ?? {}}
						onChange={(map) => {
							if (Object.keys(map).length === 0) {
								const { map: _omit, ...rest } = data;
								onUpdate(rest);
								return;
							}
							onUpdate({ ...data, map });
						}}
						valuePlaceholder="{{nodes.userId}}"
					/>
				</InspectorField>
			) : null}
		</div>
	);
}

function InspectorField({
	label,
	htmlFor,
	hint,
	action,
	error,
	children,
}: {
	label: string;
	/** Id of the control this label names. Omit only for composite fields. */
	htmlFor?: string;
	hint?: ReactNode;
	action?: ReactNode;
	error?: string;
	children: ReactNode;
}) {
	return (
		<div className="flex flex-col gap-1.5">
			<div className="flex items-center justify-between gap-2">
				<Label
					htmlFor={htmlFor}
					id={htmlFor ? `${htmlFor}-label` : undefined}
					className="text-xs text-muted-foreground"
				>
					{label}
				</Label>
				{action}
			</div>
			{hint ? <FieldHint>{hint}</FieldHint> : null}
			{children}
			{error ? <p className="text-xs text-destructive">{error}</p> : null}
		</div>
	);
}
