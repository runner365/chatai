import TurndownService from "turndown";

export function removeMarkdown(markdown: string): string {
    const turndownService = new TurndownService();
    // 直接转换为纯文本（不保留 HTML）
    return turndownService.turndown(markdown);
}
