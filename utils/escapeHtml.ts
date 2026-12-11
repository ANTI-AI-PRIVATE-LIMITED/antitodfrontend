/**
 * Escapes a value for safe interpolation into an HTML string that will be set via innerHTML
 * (e.g. react-globe.gl's arcLabel/pointLabel tooltips). Never use for values rendered through
 * normal React JSX - that path already escapes automatically.
 */
export function escapeHtml(value: unknown): string {
    return String(value ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}
