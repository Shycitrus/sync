# Prumo

Gestão comercial para quem vende em mais de um canal. O Prumo reúne, numa operação só, o que um lojista costuma espalhar entre planilha e ERP: pedidos, estoque, clientes, contas a pagar e a receber, e a situação da NF-e.

A loja de exemplo é a **Casa Lumina**, de São Paulo. Os números já vêm preenchidos para você andar pela rotina. Tudo fica neste navegador. Não há emissão real de nota, nem leitura de Mercado Livre, Shopee ou Magalu.

## Como usar

- **Início** mostra faturamento, fila de expedição, estoque no mínimo e o que vence no financeiro.
- **Pedidos** abre a venda, muda a situação (aprovar, separar, enviar, entregar), emite uma NF-e simulada e dá baixa no recebimento.
- **Produtos** ajusta entrada e saída de estoque. Uma venda baixa o saldo; um cancelamento devolve.
- **Clientes** guarda a carteira e o histórico de compras.
- **Financeiro** lista contas a receber (nascem do pedido) e contas a pagar.
- **Notas fiscais** autoriza a NF-e de demonstração. Nada é enviado à SEFAZ.
- **Canais** compara Mercado Livre, Shopee, Magalu, loja virtual e WhatsApp.

Para recomeçar, use **Restaurar dados de exemplo** no rodapé do menu.

## Rodar localmente

```bash
npm install
npm run dev
```

O servidor de desenvolvimento sobe em [http://127.0.0.1:3847](http://127.0.0.1:3847).
