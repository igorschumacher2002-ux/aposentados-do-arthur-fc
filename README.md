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

- Só os três presidentes entram: Igor, Vitor e Luiz (`src/domain/club.ts`).
- No primeiro acesso cada presidente cria um PIN de 4 a 6 dígitos. Em Configurações → Diretoria dá para trocar o próprio PIN ou redefinir o de outro presidente (ele cria um novo no próximo acesso).
- Só presidentes lançam gols, assistências e jogos, marcam pagamentos e montam os times. Cada lançamento guarda quem o fez.
- O PIN fica em hash no armazenamento local. Isso impede o uso casual, mas não é segurança de verdade: os dados ficam no navegador de um aparelho. Para os três presidentes usarem cada um o próprio celular com os mesmos dados, é preciso um servidor (veja `src/data/storage.ts`).

## Estrutura

- `src/domain/`: regras de negócio puras, sem React.
  - `draw.ts`: algoritmo do sorteio.
  - `editing.ts`: trocas manuais.
  - `balance.ts`: medidas de equilíbrio.
  - `players.ts`: duplicados e importação de listas.
  - `stats.ts`: médias e nível automático.
  - `finance.ts`: mensalidades, diárias e texto de cobrança.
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

- Defina a mensalidade e a diária do convidado. Marque quem pagou ou é isento em cada mês.
- As diárias listam os convidados que jogaram no mês.
- "Cobrar no WhatsApp" monta a mensagem com os pendentes e a chave Pix.
