# Aposentados do Arthur F.C

App de administração do jogo dos Aposentados do Arthur F.C: elenco, jogo do dia com convidados, sorteio equilibrado dos times, súmula de gols e assistências, nível automático, financeiro (mensalidades e diárias) e histórico.

## Como rodar

```bash
npm install
npm run dev          # desenvolvimento
npm test             # testes (algoritmo, estatísticas, financeiro)
npm run build        # build de produção em dist/
npm run build:embed  # um único arquivo HTML em dist-embed/
```

## Acesso

- Só os três presidentes entram: Igor, Vitor e Luis (`src/domain/club.ts`).
- No primeiro acesso cada presidente cria um PIN de 4 a 6 dígitos. Em Configurações → Diretoria dá para trocar o próprio PIN ou redefinir o de outro presidente (ele cria um novo no próximo acesso).
- Só presidentes lançam gols, assistências e jogos, marcam pagamentos e montam os times. Cada lançamento guarda quem o fez.
- O PIN fica em hash junto com os dados. Ele impede o uso casual; quem protege o banco é a senha do clube.

## Dados compartilhados (Supabase)

Com o Supabase configurado, os dados ficam num banco na nuvem e todos os aparelhos dos presidentes veem as mesmas informações, quase na hora.

1. Crie um projeto grátis em supabase.com.
2. Abra `supabase/setup.sql`, troque `TROQUE-ESTA-SENHA` pela senha do clube e rode o arquivo inteiro no SQL Editor do projeto.
3. Em Project Settings → API (ou Data API), copie a Project URL e a chave pública (anon / publishable).
4. Coloque as duas no GitHub em Settings → Secrets and variables → Actions → Variables, com os nomes `SUPABASE_URL` e `SUPABASE_KEY`, e rode a publicação de novo. (Para rodar no computador, use as variáveis `VITE_SUPABASE_URL` e `VITE_SUPABASE_KEY`.)
5. No primeiro acesso, cada aparelho pede a senha do clube uma vez.

Como funciona (`src/data/cloud.ts` e `src/data/rows.ts`):
- Cada jogador, lançamento, pagamento, sorteio e PIN é uma linha separada no banco. Dois presidentes mexendo em coisas diferentes ao mesmo tempo não apagam o trabalho um do outro; na mesma coisa, vale a última alteração.
- Os dados continuam guardados no aparelho. Sem internet o app funciona e envia as mudanças quando a conexão volta (a bolinha ao lado do nome mostra a situação).
- O primeiro aparelho a conectar com o banco vazio envia o que tem nele. Os aparelhos seguintes recebem os dados do banco.
- Sem Supabase configurado, o app funciona como antes, só no aparelho.

## Estrutura

- `src/domain/`: regras de negócio puras, sem React.
  - `draw.ts`: algoritmo do sorteio.
  - `editing.ts`: trocas manuais.
  - `balance.ts`: medidas de equilíbrio.
  - `players.ts`: duplicados e importação de listas.
  - `stats.ts`: médias e nível automático.
  - `finance.ts`: divisão da quadra por jogo, dívidas e texto de cobrança.
  - `share.ts`: texto para compartilhar.
  - `club.ts`: nome do time e presidentes.
  - Os testes ficam em `draw.test.ts`.
- `src/data/storage.ts`: interface `StorageAdapter` e a implementação com LocalStorage.
- `src/store/useAppStore.ts`: estado e ações. Grava a cada mudança.
- `src/pages/`: Início, Jogadores, Perfil, Jogo do dia, Times, Financeiro, Histórico, Configurações.

## Jogo do dia e convidados

- Selecione o elenco do dia e, se precisar, adicione convidados pelo nome. O convidado entra no sorteio e na escalação daquele dia, mas não vira jogador do elenco.
- Depois do sorteio, "Lançar súmula" registra jogos, gols e assistências de todos de uma vez. Convidados não entram na súmula.

## Como o sorteio decide

1. Tamanho dos times e jogadores bloqueados.
2. Goleiros distribuídos da forma mais equilibrada possível (sempre ativo).
3. Regras "manter juntos" e "separar".
4. Equilíbrio por posição e por nível, quando ativados.

O que essas regras não determinam é aleatório.

## Nível automático

- Índice = (gols + 0,75 × assistências) ÷ jogos. Faixas: abaixo de 0,3 → 1; 0,3 → 2; 0,7 → 3; 1,2 → 4; 2,0 ou mais → 5.
- O cálculo começa depois de 3 jogos. Goleiros e jogadores no modo manual mantêm o nível definido.

## Financeiro

- Cobrança por jogo: o valor da quadra (padrão R$ 160,00) é dividido entre todos que estavam no sorteio daquele dia, convidados inclusive. A parte de cada um é arredondada para cima no centavo.
- Um jogo por data: se sortear de novo no mesmo dia, vale o sorteio mais recente.
- Dá para mudar o valor da quadra só em um jogo.
- Para cada jogo, marque quem pagou (ou "Todos pagaram"). "Quem está devendo" soma todos os jogos em aberto, com o botão "Quitar".
- "Cobrar no WhatsApp" monta a mensagem do jogo com o cálculo, os pendentes e a chave Pix.
