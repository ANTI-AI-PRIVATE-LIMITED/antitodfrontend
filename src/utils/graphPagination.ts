// Each graph owns its own cursors. A null cursor marks the final page.
export class GraphPagination {
  private nodes = new Map<string, { cursor?: string | null; page: number; pending: boolean }>();

  private controller = new AbortController();

  get signal() {
    return this.controller.signal;
  }

  reset() {
    this.controller.abort();
    this.controller = new AbortController();
    this.nodes.clear();
  }

  async load<T extends { nextCursor: string | null }>(
    key: string,
    fetchPage: (cursor?: string) => Promise<T>
  ) {
    const state = this.nodes.get(key) ?? { page: 0, pending: false };
    if (state.pending || state.cursor === null) return;
    this.nodes.set(key, state);
    state.pending = true;
    try {
      const result = await fetchPage(state.cursor);
      if (this.nodes.get(key) !== state) return;
      state.cursor = result.nextCursor;
      return { result, pageIndex: state.page++ };
    } catch (error) {
      if (this.nodes.get(key) === state) throw error;
    } finally {
      state.pending = false;
    }
  }
}
