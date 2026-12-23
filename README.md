# Sync

Da venda ao envio. A venda é da unidade: a escola com a data de colação. Cada formando fica com o próprio contrato, os itens e o preço daquele momento. O contrato também é a ordem de serviço.

Os contratos, os formandos e a produção ficam no servidor, no mesmo banco do login. A senha fica no servidor, e a sessão não é um identificador solto na página. Os arquivos grandes continuam no navegador em que foram enviados. Não há cobrança real. O link colado do Dropbox continua valendo. Com a conta conectada, o site lista a pasta, puxa as fotos e cria o link. A chave e o segredo do app ficam em DROPBOX_APP_KEY e DROPBOX_APP_SECRET. A URL de retorno é https://sync-shycitrus.vercel.app/api/dropbox/callback.

## O fluxo

1. **Login.** Admin, vendedor e operador entram com e-mail e senha. Na entrada, o cadastro cria vendedor ou operador. O admin cria as outras contas, inclusive outro admin, e pode marcar um perfil já cadastrado como admin. A precificação (para todos ou para uma pessoa) e as cláusulas padrão dos contratos ficam no painel do admin. Redefinir a senha na entrada pede a senha atual. O admin vê a operação e, nos contratos, filtra também por vendedor. O vendedor vê vender, contratos, financeiro, SAC, relatórios, montagens e só as próprias visitas. O operador vê montagens, produção, estoque, SAC e relatórios.
2. **Visita.** O nome do formando é digitado na hora. A visita de um vendedor não aparece no login de outro. A unidade é a escola com a data de colação. Cada formando da unidade recebe um número de contrato.
3. **Venda.** A venda nova nasce pela unidade e gera um contrato por formando. Cada item incluído pede o arquivo de cada formando. O arquivo pessoal do aluno continua opcional. O preço fica gravado no contrato: mudar a tabela depois não altera contrato já fechado. Cancelar um formando não cancela os outros. O preço começa em A definir e só entra na venda depois que o admin grava o valor.
4. **Produção.** A fila, os grupos, as tags, o prazo de 3 meses, a planilha, o ZIP, a montagem e o Dropbox leem o contrato do formando dentro da unidade. O álbum vendido entra na produção e no grupo da escola com a data de colação. A planilha lista o formando. O que foi publicado na montagem sem contrato entra no mês do envio, com tag. Admin e operador marcam tags e filtram a fila por elas. O operador vê o arquivo e quem enviou. O link colado do Dropbox e a pasta escolhida continuam. O cartão do álbum fica vermelho depois de 3 meses da venda.
5. **Estoque.** O álbum tem número e fotos, e fica ligado à unidade e ao formando. Álbum vendido aponta para o contrato desse formando. O lote de saída leva o representante. O mesmo álbum não sai em dois lotes ativos. A devolução devolve o álbum ao estoque e fica no histórico.
6. **Financeiro.** Cada contrato ganha parcelas e vencimentos. A venda continua vendida mesmo sem pagamento. Pagamento parcial reduz o saldo. Atraso aparece quando o vencimento passou e ainda há saldo. Estorno devolve o saldo e fica no histórico. O acerto do representante soma os lançamentos ainda não acertados. Acerto pago não se edita: a correção é um lançamento novo. Não há baixa bancária e a comissão não é calculada.
7. **SAC.** O protocolo tem número único e fica ligado ao contrato do formando, com categoria, descrição, responsável, datas e status. Cada interação entra no histórico. A busca encontra nome, contrato ou protocolo.
8. **Relatórios.** O painel mostra os indicadores de cada unidade, com a fórmula ao lado, inclusive o cancelamento. Álbuns vendidos batem com os contratos não cancelados da unidade. A busca encontra nome, contrato ou protocolo, e o relatório sai em xlsx.
9. **Montagem.** A aba é livre: revista, álbum, diploma e foto-tela abrem sem contrato e sem filtro de vendedor. A revista gera um booklet saddle stitch em 24×30 cm, com escala ou recorte. O álbum mostra as fotos importadas ou vindas de um link do Dropbox, permite excluir a selecionada e gera o PDF em 30,5×23,5 cm ou 35,5×26,5 cm. O diploma é o arquivo que se envia, com o nome de quem recebe.

**Limpar este navegador** apaga só a cópia local e busca de novo a operação no servidor. A cor do site fica só neste navegador, no mesmo rodapé e na tela de entrada.

## Rodar localmente

```bash
npm install
npm run dev
```

Abre em [http://127.0.0.1:3847](http://127.0.0.1:3847).
