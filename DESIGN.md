# DESIGN.md — design system

## Interface: InovaSala (modo "Operate" — ferramenta de trabalho)

A marca vive nos detalhes; a tela some na tarefa.

- **Cores** (tokens em `app/globals.css`, nunca hex solto em componente):
  - escuro (a casa da InovaSala): fundo `#050505`, superfície `#0d0d0d`/`#141414`, borda `#232323`,
    texto `#f5f5f4`, apoio `#a8a29e`, laranja `#fb923c` (texto) / `#f97316` (preenchimento);
  - claro (derivado): papel quente `#f7f5f2`, superfície `#ffffff`/`#f1eeea`, borda `#e2ddd6`,
    texto `#0c0a09`, apoio `#57534e`, laranja **`#c2410c` como texto** (o `#f97316` dá 2,8:1 no branco).
  - Botão primário: `#f97316` com texto `#0a0a0a` (7,1:1) nos dois temas.
  - Cabeçalho **sempre preto**, nos dois temas.
  - Estados: `--ok-*`, `--warn-*`, `--err-*` (fundo/texto/borda calibrados AA nos dois temas).
- **Tipografia**: Bricolage Grotesque **só** em título de página (`.titulo-pagina`) e no login; Inter em
  todo o resto (rótulos, botões, dados). Números de tabela com `tabular-nums`.
- **Forma**: cantos 6–12 px (`--radius-*`), pílula em selo/segmentado; sombra suave com deslocamento.
- **Vocabulário único** (`@layer components`): `.btn` + `.btn-primario|secundario|fantasma|perigo`,
  `.campo`, `.campo-celula`, `.rotulo`, `.ajuda`, `.cartao`, `.tabela`, `.selo(-ok|-aviso|-erro|-marca)`,
  `.alerta(-erro|-aviso|-ok)`. Nada de paleta crua do Tailwind (`amber-*`, `red-*`…) — há teste que barra.
- **Tema**: claro · escuro · seguir o sistema (cookie `tema`; sem script de bloqueio — o CSS resolve o
  "sistema" por `prefers-color-scheme`, inclusive a variante `dark:` do Tailwind).
- CSS de base mora em `@layer base`: no Tailwind 4, CSS fora de camada vence os componentes.

## Relatório PDF: marca da organização (hoje Contabilidade Ramos)

Fonte da verdade: `lib/relatorio/marca.ts` (manual de marca da Contabilidade Ramos, 2026).
Marinho `#15305F` (faixa, cabeçalho de tabela), azul `#0E44A9` (fios, números de capa), grafite `#242424`,
cinza `#666768`. **Forum** só no título fixo; **Lora** em seções e na frase de capa; **Montserrat** em dados
e tabelas. Logo branco sobre a faixa marinho; logo marinho no cabeçalho das páginas 2+. Fontes recortadas
para o cp1252 (todo caractere tem glifo). Trocar de organização = trocar `marca.ts` + `assets/relatorio/marca`
+ `npm run relatorio:ativos`.
