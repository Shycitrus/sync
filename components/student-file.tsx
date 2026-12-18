"use client";

import { Field } from "@/components/bits";
import { Input } from "@/components/ui/input";

const MAX_BYTES = 40 * 1024 * 1024;

export function StudentFileField({
  existingName,
  file,
  onFile,
  onReject,
}: {
  existingName?: string;
  file: File | null;
  onFile: (file: File | null) => void;
  onReject: (message: string) => void;
}) {
  return (
    <Field
      label="Arquivo pessoal do Aluno"
      hint="Obrigatório para concluir o cadastro. Um arquivo basta, e ele segue para a produção."
    >
      <Input
        type="file"
        className="h-10"
        aria-label="Arquivo pessoal do Aluno"
        onChange={(event) => {
          const next = event.target.files?.[0] ?? null;
          if (next && next.size > MAX_BYTES) {
            onReject("O arquivo passa de 40 MB. Envie um arquivo menor.");
            event.target.value = "";
            onFile(null);
            return;
          }
          onFile(next);
        }}
      />
      <span className="block text-sm text-muted-foreground">
        {file
          ? `Selecionado: ${file.name}`
          : existingName
            ? `Já enviado: ${existingName}`
            : "Nenhum arquivo selecionado."}
      </span>
    </Field>
  );
}
