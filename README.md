# Prumo Formaturas

Operação de venda de formatura na casa do formando. O vendedor registra álbum, diploma, foto-tela, revista e álbum com estojo. A venda gera um contrato preenchível, que também é a ordem de serviço. O link do Dropbox entra num ZIP junto com esse contrato. Cada item segue venda, produção, conferência e envio.

Os formandos e as vendas de exemplo são da carteira da Prumo Formaturas, em São Paulo. Tudo fica neste navegador. Não há cobrança real, nem acesso à conta do Dropbox: o ZIP só baixa um link que esteja compartilhado com qualquer pessoa.

## O fluxo

1. **Visita.** O vendedor abre **Vender**, escolhe o formando (ou cadastra na hora) e os itens.
2. **Contrato.** O Prumo abre o contrato preenchido. Dá para completar prazo, combinação, assinatura e o link do Dropbox.
3. **ZIP.** **Baixar ZIP da OS** monta uma pasta com `ordem-de-servico.html` e o arquivo de cada item. Pasta do Dropbox entra como zip; arquivo entra com o nome original.
4. **Produção.** Sem o link, o item fica na venda. Com o link, segue para produção.
5. **Conferência.** Se o material falhar, volta para produção com o motivo.
6. **Envio.** Depois da conferência, o item sai com rastreio e pode ser marcado como entregue.

Para recomeçar, use **Restaurar dados de exemplo** no rodapé do menu.

## Rodar localmente

```bash
npm install
npm run dev
```

O servidor de desenvolvimento sobe em [http://127.0.0.1:3847](http://127.0.0.1:3847).
