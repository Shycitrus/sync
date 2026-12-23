import JSZip from "jszip";
import { PRODUCTS, osNumber } from "@/lib/catalog";
import { contractHtml } from "@/lib/contract-html";
import { LinkError } from "@/lib/dropbox";
import { fetchDropboxFile } from "@/lib/dropbox-fetch";
import { downloadDropboxLink } from "@/lib/server/dropbox-api";
import type { ZipRequest } from "@/lib/zip-request";

const TOTAL_CAP = 80 * 1024 * 1024;

export async function buildOrderZip(file: ZipRequest): Promise<Uint8Array> {
  const zip = new JSZip();
  const root = file.number;
  zip.file(
    `${root}/LEIA-ME.txt`,
    [
      `Ordem de serviço ${file.number}.`,
      "Abra ordem-de-servico.html para ver o contrato.",
      "Cada item tem uma pasta. Se o link do Dropbox era uma pasta, o arquivo .zip dela é o pacote original.",
      "Itens sem link trazem um aviso no lugar do arquivo.",
      "",
    ].join("\n"),
  );
  zip.file(`${root}/ordem-de-servico.html`, contractHtml(file));

  let total = 0;
  for (const item of file.items) {
    const product = PRODUCTS[item.kind];
    const folder = `${root}/${product.code}-${product.slug}`;
    if (!item.dropboxUrl) {
      zip.file(
        `${folder}/aguardando-dropbox.txt`,
        [
          "Aguardando o link do Dropbox.",
          "",
          `Item: ${product.label}`,
          `OS: ${osNumber(file.number, item.kind)}`,
          `Formando: ${file.graduate.name}`,
          "",
          "Na visita, o vendedor cola o link compartilhado com qualquer pessoa.",
          "Na próxima geração deste ZIP, o arquivo entra nesta pasta.",
          "",
        ].join("\n"),
      );
      continue;
    }
    try {
      const downloaded = (await downloadDropboxLink(item.dropboxUrl)) ?? (await fetchDropboxFile(item.dropboxUrl));
      total += downloaded.bytes.byteLength;
      if (total > TOTAL_CAP) {
        throw new LinkError("Os arquivos do Dropbox passam de 80 MB somados.");
      }
      const entry = `${folder}/${downloaded.filename}`;
      if (entry.includes("..")) {
        throw new LinkError("O nome do arquivo vindo do Dropbox não pôde ser usado.");
      }
      zip.file(entry, downloaded.bytes);
    } catch (error) {
      const message = error instanceof LinkError ? error.message : "Não foi possível baixar o arquivo.";
      throw new LinkError(`${product.label}: ${message}`);
    }
  }

  return zip.generateAsync({
    type: "uint8array",
    compression: "DEFLATE",
    compressionOptions: { level: 6 },
  });
}
