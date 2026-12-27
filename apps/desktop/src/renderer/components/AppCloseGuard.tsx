import { IconPlayerStop } from "@tabler/icons-react";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { useShallow } from "zustand/react/shallow";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert.js";
import { Button } from "@/components/ui/button.js";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@/components/ui/dialog.js";
import { desktopRpc, onCloseRequested } from "@/lib/windowLifecycle.js";
import { useQuesterStore } from "@/stores/quester-store.js";
import {
	selectAnyDirty,
	selectDirtyTabIds,
	selectInFlightActivity,
} from "@/stores/selectors.js";

export function AppCloseGuard() {
	const activity = useQuesterStore(useShallow(selectInFlightActivity));
	const isLoading = useQuesterStore((s) => s.isLoading);
	const dirtyCount = useQuesterStore((s) => selectDirtyTabIds(s).length);
	const hasUnsavedChanges = useQuesterStore(
		(s) => selectAnyDirty(s) || s.canvasDirty,
	);
	const stopAllFlows = useQuesterStore((s) => s.stopAllFlows);
	const [open, setOpen] = useState(false);
	const [waiting, setWaiting] = useState(false);
	const [saving, setSaving] = useState(false);
	const [error, setError] = useState<string | null>(null);
	const hasActivity =
		isLoading || activity.runningFlows > 0 || activity.sendingRequests > 0;

	const requestNativeClose = useCallback(async () => {
		try {
			await desktopRpc.confirmWindowClose();
		} catch (err) {
			setOpen(true);
			setError(
				err instanceof Error
					? err.message
					: "Could not close the application window.",
			);
		}
	}, []);

	const cancelClose = useCallback(async () => {
		try {
			await desktopRpc.cancelWindowClose();
			setOpen(false);
			setWaiting(false);
			setError(null);
		} catch (err) {
			setError(
				err instanceof Error
					? err.message
					: "Could not cancel the close request.",
			);
		}
	}, []);

	useEffect(() => {
		void desktopRpc.rendererReady().catch((err: unknown) => {
			toast.error(
				err instanceof Error
					? err.message
					: "Could not initialize window close protection.",
			);
		});
		return onCloseRequested(() => {
			const state = useQuesterStore.getState();
			const inFlight = selectInFlightActivity(state);
			const hasActivity =
				state.isLoading ||
				inFlight.runningFlows > 0 ||
				inFlight.sendingRequests > 0;
			setError(null);
			setWaiting(false);
			if (hasActivity || selectAnyDirty(state) || state.canvasDirty) {
				setOpen(true);
			} else {
				void requestNativeClose();
			}
		});
	}, [requestNativeClose]);

	useEffect(() => {
		if (!waiting || hasActivity) return;
		setWaiting(false);
		if (!hasUnsavedChanges) {
			setOpen(false);
			void requestNativeClose();
		}
	}, [hasActivity, hasUnsavedChanges, requestNativeClose, waiting]);

	const saveAndClose = async () => {
		setSaving(true);
		setError(null);
		try {
			const store = useQuesterStore.getState();
			for (const tabId of selectDirtyTabIds(store)) {
				await store.saveActiveTab(tabId);
			}
			const latest = useQuesterStore.getState();
			const inFlight = selectInFlightActivity(latest);
			if (
				selectAnyDirty(latest) ||
				latest.canvasDirty ||
				latest.isLoading ||
				inFlight.runningFlows > 0 ||
				inFlight.sendingRequests > 0
			) {
				throw new Error(
					"Some changes could not be saved or work is still active. Resolve it before closing.",
				);
			}
			setOpen(false);
			await requestNativeClose();
		} catch (err) {
			setError(err instanceof Error ? err.message : "Could not save changes.");
		} finally {
			setSaving(false);
		}
	};

	const discardAndClose = async () => {
		const state = useQuesterStore.getState();
		const currentActivity = selectInFlightActivity(state);
		if (
			state.isLoading ||
			currentActivity.runningFlows > 0 ||
			currentActivity.sendingRequests > 0
		) {
			return;
		}
		setOpen(false);
		await requestNativeClose();
	};

	const activityLabels = [
		isLoading ? "Workspace loading" : null,
		activity.runningFlows > 0
			? `${activity.runningFlows} flow${activity.runningFlows === 1 ? "" : "s"} running`
			: null,
		activity.sendingRequests > 0
			? `${activity.sendingRequests} request${activity.sendingRequests === 1 ? "" : "s"} processing`
			: null,
	].filter((label): label is string => label !== null);

	return (
		<Dialog
			open={open}
			onOpenChange={(nextOpen) => {
				if (!nextOpen) void cancelClose();
			}}
		>
			<DialogContent showCloseButton={false}>
				<DialogHeader>
					<DialogTitle>Before you close Quester Studio</DialogTitle>
					<DialogDescription>
						{hasActivity
							? "Active work will be interrupted if the app closes."
							: "Choose what to do with your unsaved changes."}
					</DialogDescription>
				</DialogHeader>
				<div className="flex flex-col gap-2 text-sm">
					{activityLabels.map((label) => (
						<p key={label} className="text-muted-foreground">
							{label}
						</p>
					))}
					{hasUnsavedChanges ? (
						<p className="text-muted-foreground">
							{dirtyCount > 0
								? `${dirtyCount} editor${dirtyCount === 1 ? "" : "s"} have unsaved changes.`
								: "The canvas has unsaved changes."}
						</p>
					) : null}
					{waiting && hasActivity ? (
						<p className="text-muted-foreground">
							Waiting for active work to finish. The app will close afterward
							unless there are unsaved changes.
						</p>
					) : null}
					{activity.sendingRequests > 0 ? (
						<p className="text-xs text-muted-foreground">
							Requests cannot be cancelled and must finish before closing.
						</p>
					) : null}
					{error ? (
						<Alert variant="destructive">
							<AlertTitle>Could not close safely</AlertTitle>
							<AlertDescription>{error}</AlertDescription>
						</Alert>
					) : null}
				</div>
				<DialogFooter>
					<Button
						type="button"
						variant="outline"
						onClick={() => void cancelClose()}
						disabled={saving}
					>
						Keep app open
					</Button>
					{hasActivity ? (
						waiting ? null : (
							<>
								<Button
									type="button"
									variant="outline"
									onClick={() => setWaiting(true)}
								>
									Wait for work
								</Button>
								<Button
									type="button"
									variant="destructive"
									disabled={activity.runningFlows === 0}
									onClick={() => {
										stopAllFlows();
										setWaiting(true);
									}}
								>
									<IconPlayerStop data-icon="inline-start" />
									Stop flows and wait
								</Button>
							</>
						)
					) : hasUnsavedChanges ? (
						<>
							<Button
								type="button"
								variant="destructive"
								onClick={() => void discardAndClose()}
							>
								Discard and close
							</Button>
							<Button
								type="button"
								onClick={() => void saveAndClose()}
								disabled={saving}
							>
								{saving ? "Saving…" : "Save and close"}
							</Button>
						</>
					) : null}
				</DialogFooter>
			</DialogContent>
		</Dialog>
	);
}
