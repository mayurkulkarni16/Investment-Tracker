import * as pdfjsLib from 'pdfjs-dist';
import pdfjsWorker from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfjsWorker;

export class PdfPasswordError extends Error {
  readonly incorrect: boolean;
  constructor(incorrect: boolean) {
    super(incorrect ? 'Incorrect PDF password' : 'This PDF is password-protected');
    this.incorrect = incorrect;
  }
}

/**
 * Reads a statement PDF into visual lines. Statements lay transactions out as table rows, so
 * text items are grouped by their vertical position and joined left-to-right with tabs.
 */
export async function extractStatementLines(file: File, password: string): Promise<string[]> {
  const task = pdfjsLib.getDocument({ data: await file.arrayBuffer(), password: password || undefined });
  try {
    const pdf = await task.promise;
    const lines: string[] = [];
    for (let p = 1; p <= pdf.numPages; p++) {
      const page = await pdf.getPage(p);
      const content = await page.getTextContent();
      const rows: { y: number; cells: { x: number; text: string }[] }[] = [];
      for (const item of content.items) {
        if (!('str' in item) || !item.str.trim()) continue;
        const [x, y] = [item.transform[4], item.transform[5]];
        let row = rows.find(r => Math.abs(r.y - y) <= 3);
        if (!row) rows.push(row = { y, cells: [] });
        row.cells.push({ x, text: item.str.trim() });
      }
      rows.sort((a, b) => b.y - a.y);
      for (const row of rows) lines.push(row.cells.sort((a, b) => a.x - b.x).map(c => c.text).join('\t'));
    }
    return lines;
  } catch (err) {
    if (err instanceof Error && err.name === 'PasswordException') {
      throw new PdfPasswordError((err as Error & { code?: number }).code === pdfjsLib.PasswordResponses.INCORRECT_PASSWORD);
    }
    throw err;
  } finally {
    await task.destroy();
  }
}
