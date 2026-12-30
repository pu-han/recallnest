export function escapeTemplateBraces(text: string): string {
    return text.includes('{{') ? text.replaceAll('{{', '{ {') : text;
}
