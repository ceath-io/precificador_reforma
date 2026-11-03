# ADR-PT-006 — Aritmética monetária decimal e política explícita de arredondamento

Status: Accepted

## Contexto

JavaScript `number` usa ponto flutuante binário e pode introduzir diferenças incompatíveis com um motor tributário auditável.

## Decisão

O núcleo tributário e de precificação deve adotar uma abstração única `Money`/`Rate` baseada em decimal exato ou inteiros escalados.

É proibido usar `number` binário como representação autoritativa de valores monetários, bases, tributos e taxas do motor.

A política de arredondamento deve:
- ser configurável/versionada quando a norma exigir;
- registrar estágio do arredondamento (item/documento/período);
- ser testada com casos de borda;
- aparecer na memória de cálculo.

## Consequências

- O agente deve decidir uma implementação concreta na primeira slice do engine.
- Nova dependência de decimal exige justificativa e aprovação conforme convenções do repo; alternativa é BigInt escalado.
- APIs serializam valores monetários/taxas em strings decimais.
