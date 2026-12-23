import JSZip from "jszip";

export type ImportRow = Record<string, string>;

const ALIASES: Record<string, string> = {
  nome: "name",
  name: "name",
  telefone: "phone",
  phone: "phone",
  curso: "course",
  course: "course",
  turma: "className",
  endereco: "address",
  "endereço": "address",
  address: "address",
  cidade: "city",
  city: "city",
  uf: "state",
  estado: "state",
  email: "email",
  "e-mail": "email",
};

function splitCsvLine(line: string, sep: string): string[] {
  const cells: string[] = [];
  let current = "";
  let quoted = false;
  for (let index = 0; index < line.length; index += 1) {
    const char = line[index];
    if (char === '"') {
      if (quoted && line[index + 1] === '"') {
        current += '"';
        index += 1;
      } else quoted = !quoted;
      continue;
    }
    if (char === sep && !quoted) {
      cells.push(current.trim());
      current = "";
      continue;
    }
    current += char;
  }
  cells.push(current.trim());
  return cells;
}

export function parseCsv(text: string): string[][] {
  const lines = text.replace(/^\uFEFF/, "").split(/\r?\n/).filter((line) => line.trim());
  const sep = lines[0]?.includes(";") && !lines[0].includes(",") ? ";" : ",";
  return lines.map((line) => splitCsvLine(line, sep));
}

function keyOf(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toLocaleLowerCase("pt-BR");
}

export function rowsFromTable(table: string[][]): { rows: ImportRow[]; errors: string[] } {
  if (table.length === 0) return { rows: [], errors: ["A planilha está vazia."] };
  const header = table[0].map(keyOf);
  const mapped = header.map((cell) => ALIASES[cell] ?? "");
  const hasHeader = mapped.includes("name");
  const columns = hasHeader ? mapped : ["name", "phone", "course", "className", "address", "city", "state", "email"];
  const body = hasHeader ? table.slice(1) : table;
  const rows: ImportRow[] = [];
  const errors: string[] = [];
  body.forEach((cells, index) => {
    const line = index + (hasHeader ? 2 : 1);
    if (cells.every((cell) => !cell.trim())) return;
    const row: ImportRow = {};
    columns.forEach((column, columnIndex) => {
      if (column) row[column] = cells[columnIndex] ?? "";
    });
    if (!row.name) errors.push(`Linha ${line}: falta o nome.`);
    rows.push({ ...row, line: String(line) });
  });
  return { rows, errors };
}

function xmlText(value: string): string {
  return value
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, "&");
}

export async function parseXlsx(bytes: Uint8Array): Promise<string[][]> {
  const zip = await JSZip.loadAsync(bytes);
  const sharedXml = await zip.file("xl/sharedStrings.xml")?.async("string");
  const shared: string[] = [];
  if (sharedXml) {
    for (const match of sharedXml.matchAll(/<si>([\s\S]*?)<\/si>/g)) {
      const text = [...match[1].matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)].map((part) => xmlText(part[1])).join("");
      shared.push(text);
    }
  }
  const sheet = await zip.file("xl/worksheets/sheet1.xml")?.async("string");
  if (!sheet) throw new Error("A planilha não tem a primeira aba.");
  const table: string[][] = [];
  for (const rowMatch of sheet.matchAll(/<row[^>]*>([\s\S]*?)<\/row>/g)) {
    const cells: string[] = [];
    for (const cell of rowMatch[1].matchAll(/<c([^>]*)>([\s\S]*?)<\/c>/g)) {
      const ref = /r="([A-Z]+)\d+"/.exec(cell[1])?.[1] ?? "";
      const column = ref.split("").reduce((sum, letter) => sum * 26 + letter.charCodeAt(0) - 64, 0) - 1;
      const inline = /<t[^>]*>([\s\S]*?)<\/t>/.exec(cell[2])?.[1];
      const raw = /<v>([\s\S]*?)<\/v>/.exec(cell[2])?.[1] ?? "";
      const value = cell[1].includes('t="s"') ? (shared[Number(raw)] ?? "") : xmlText(inline ?? raw);
      while (cells.length < column) cells.push("");
      cells[column] = value.trim();
    }
    table.push(cells);
  }
  return table;
}
