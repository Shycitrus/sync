# Prumo Formaturas

Operação de venda de formatura na casa do formando. O vendedor registra álbum, diploma, foto-tela, revista e álbum com estojo, e pode marcar arquivo digital. A venda gera um contrato preenchível, que também é a ordem de serviço. O cadastro do aluno exige um arquivo, e esse arquivo segue para a produção. Cada item segue venda, produção, conferência e envio.

Os formandos e as vendas de exemplo são da carteira da Prumo Formaturas, em São Paulo. Tudo fica neste navegador. Não há cobrança real, nem acesso à conta do Dropbox: o ZIP só baixa um link que esteja compartilhado com qualquer pessoa.

## O fluxo

1. **Login.** Admin, vendedor e operador entram com e-mail e senha. O cadastro cria a conta, e a senha pode ser redefinida. O admin vê tudo. O vendedor vê vender, contratos, formandos e só as próprias visitas. O operador vê montagens, produção e formandos.
2. **Arquivo.** Um arquivo no cadastro basta para seguir. Arquivo digital é só uma caixinha, sem segundo envio.
3. **Contrato.** O Prumo abre o contrato preenchido. Dá para completar prazo, combinação, assinatura e, se quiser, um link do Dropbox.
4. **Produção.** Os itens novos entram na produção já com o arquivo do cadastro. Dá para filtrar por escola, ano, mês, contrato, formando e item. A planilha traz finalizado, pendente e atrasado, este depois de 3 meses da venda.
5. **Montagem.** Revista, álbum e diploma. A revista pode diagramar as fotos no espaço vazio de um ZIP de templates, e essa opção liga e desliga. O álbum sai em booklet saddle stitch. A produção gera uma planilha com finalizado, pendente e atrasado.
6. **Conferência.** Se o material falhar, volta para produção com o motivo.
7. **Envio.** Depois da conferência, o item sai com rastreio e pode ser marcado como entregue.

Para recomeçar, use **Restaurar dados de exemplo** no rodapé do menu.

## Rodar localmente

```bash
npm install
npm run dev
```

O servidor de desenvolvimento sobe em [http://127.0.0.1:3847](http://127.0.0.1:3847).
