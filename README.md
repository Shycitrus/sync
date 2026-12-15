# Sync

Da venda ao envio. O vendedor registra álbum, diploma, foto-tela, revista e álbum com estojo na casa do formando. A venda gera o contrato, que também é a ordem de serviço. O arquivo do cadastro segue para a produção.

Os contratos ficam neste navegador. A senha fica no servidor, e a sessão não é um identificador solto na página. Não há cobrança real, nem acesso à conta do Dropbox: o ZIP só baixa um link compartilhado com qualquer pessoa.

## O fluxo

1. **Login.** Admin, vendedor e operador entram com e-mail e senha. Na entrada, o cadastro cria vendedor ou operador. O admin cria as outras contas e troca senhas em Vendedores. Redefinir a senha na entrada pede a senha atual. O admin vê a operação. O vendedor vê vender, contratos e só as próprias visitas. O operador vê montagens e produção.
2. **Visita.** O nome do formando é digitado na hora. A visita de um vendedor não aparece no login de outro.
3. **Venda.** Um arquivo no cadastro basta. O contrato nasce preenchido.
4. **Produção.** A fila separa por mês e gera planilha, com finalizado, pendente e atrasado depois de 3 meses da venda.
5. **Montagem.** A revista sai em booklet saddle stitch, e pode diagramar fotos no espaço vazio de um ZIP de templates. O álbum mostra as fotos importadas ou vindas de um link do Dropbox, permite excluir a selecionada e gera o PDF em 30,5×23,5 cm ou 35,5×26,5 cm. O diploma é o arquivo que se envia, sem gerar uma lâmina.

Para recomeçar a operação, use **Limpar este navegador** no rodapé do menu. As contas permanecem.

## Rodar localmente

```bash
npm install
npm run dev
```

Abre em [http://127.0.0.1:3847](http://127.0.0.1:3847).
