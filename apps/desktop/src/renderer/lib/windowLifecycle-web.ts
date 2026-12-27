export const desktopRpc = {
	rendererReady: async () => ({ ok: true as const }),
	confirmWindowClose: async () => ({ ok: true as const }),
	cancelWindowClose: async () => ({ ok: true as const }),
};

export function onCloseRequested(_listener: () => void): () => void {
	return () => {};
}
