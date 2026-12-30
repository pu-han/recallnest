export function escapeTemplateBraces(text        )         {
    return text.includes('{{') ? text.replaceAll('{{', '{ {') : text;
}


//# sourceURL=source/memory-inject/src/braces.ts