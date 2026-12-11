# Prumo Formaturas

Operação de venda de formatura na casa do formando. O vendedor registra álbum, diploma, foto-tela, revista e álbum com estojo, e pode marcar arquivo digital. A venda gera um contrato preenchível, que também é a ordem de serviço. O cadastro do aluno exige um arquivo, e esse arquivo segue para a produção. Cada item segue venda, produção, conferência e envio.

Os formandos e as vendas de exemplo são da carteira da Prumo Formaturas, em São Paulo. Tudo fica neste navegador. Não há cobrança real, nem acesso à conta do Dropbox: o ZIP só baixa um link que esteja compartilhado com qualquer pessoa.

## O fluxo

1. **Visita.** O admin marca a visita em **Visitas**. Ela aparece só no perfil daquele vendedor. Na casa, o vendedor entra no próprio login e abre **Vender**.
2. **Arquivo.** Um arquivo no cadastro basta para seguir. Arquivo digital é só uma caixinha, sem segundo envio.
3. **Contrato.** O Prumo abre o contrato preenchido. Dá para completar prazo, combinação, assinatura e, se quiser, um link do Dropbox.
4. **Produção.** Os itens novos entram na produção já com o arquivo do cadastro. A fila separa por mês. Álbum e álbum com estojo ficam verdes dentro do prazo de 3 meses, amarelos quando o prazo se aproxima e vermelhos depois dele. Dá para filtrar por escola, mês, A–Z, mais antigo e mais novo.
5. **Montagem.** Em **Montagens**, álbum e álbum com estojo geram um booklet saddle stitch, e dá para excluir foto. A revista é montada página a página, com capa, texto e fotos. A foto-tela se adapta para 30×40 ou 40×30, por recorte ou escala.
6. **Conferência.** Se o material falhar, volta para produção com o motivo.
7. **Envio.** Depois da conferência, o item sai com rastreio e pode ser marcado como entregue.

Para recomeçar, use **Restaurar dados de exemplo** no rodapé do menu.

## Rodar localmente

```bash
npm install
npm run dev
```

O servidor de desenvolvimento sobe em [http://127.0.0.1:3847](http://127.0.0.1:3847).
