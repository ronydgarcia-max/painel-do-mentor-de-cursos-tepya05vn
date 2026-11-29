# PROTOCOLO DE RECUPERAÇÃO — REGRESSÃO DO painel-mentor.html (Fase 1)

**Projeto:** Plataforma Cursos (Cursos-API / Painel do Mentor)
**Documento:** `docs/operacoes/RECUPERACAO_PAINEL_REGRESSAO.md`
**Data:** 2026-11-29
**Ambiente:** Workspace GoSkip (isolado da VPS)
**Diretriz de Segurança:** ZERO senhas, tokens ou credenciais. Marcador oficial: `[TOKEN_REMOVIDO_E_ROTACIONADO]`.

---

## 1. O QUE ACONTECEU

O arquivo canônico do painel foi REGREDIDO num commit do workspace posterior
ao v0.0.52: `docs/fase1/NOVO_PAINEL/painel-mentor.html` e o espelho
`public/docs/fase1/NOVO_PAINEL/painel-mentor.html` passaram a conter o mock
antigo "Referência Visual Aprovada" (sha256
`b9c3c701fd9e2e5bc51b619366b79c0223372fbff854a04aacd3c3f6f34d11d8`),
substituindo a versão canônica.

**Evidência da regressão (medida, não presumida):**

- O oráculo `pocketbase/migrations/0016_oraculo_pos_parte4.js` mediu, sobre os
  bytes HTTP servidos pela prévia em 2026-11-29 15:31 (v0.0.52),
  SHA-256 `2c212e57f1c07fd80f5e988b56b08be539a763670d17bdfc199a32ba15cc8241`
  com 63.830 bytes nesse mesmo caminho — registros
  `0016_PAINEL_SHA256_DOCS` / `0016_PAINEL_SHA256_PUBLIC` no banco
  `oraculo_fase1` (coleção, tabela de pares `0016_PAINEL`).
- Um GET na URL pública da prévia hoje retorna o HTML do mock (o corpo começa
  com a seção "Referência Visual Aprovada • As 7 Ressalvas Vinculantes do
  Operador"), provando que os bytes canônicos já não estão mais nem na origem.
- O raw do repositório dedicado
  `ronydgarcia-max/painel-do-mentor-de-cursos-tepya05vn` (`main`) também serve
  o mock.

**Escopo do dano — confinado aos DOIS arquivos do painel.** Todos os demais
pontos do projeto que citam o hash do painel já apontam para
`2c212e57...8241` e NÃO precisam de ajuste após a restauração:

- `src/lib/manifestHelper.ts` (campo `sha256Esperado` do artefato `painel`);
- `tests/integridade-artefatos.test.mjs` (tabela de hashes esperados);
- `docs/operacoes/testar-fase1-vps.sh` (`HASH_ESPERADO_PAINEL`);
- `docs/fase1/VERIFICACAO_ARTEFATOS.md` (seções 0.3 e 1);
- `docs/fase1/TESTE_PRE_HOMOLOGACAO_VPS.md`;
- `docs/operacoes/espelhar-fase1-workspace.sh`;
- os espelhos correspondentes em `public/docs/`.

## 2. REGRA PERMANENTE (VIGENTE — NÃO VIOLAR)

Regra registrada em `docs/fase1/VERIFICACAO_ARTEFATOS.md` §0.3: **hash só de
cálculo SHA-256 real sobre os bytes — o html NUNCA é ajustado para "bater"
num hash antigo**. A recuperação deve ser feita EXCLUSIVAMENTE restaurando o
blob exato do histórico git. REGENERAR ou REDIGITAR o conteúdo é proibido:
qualquer reconstrução que não calcule `2c212e57...8241` criaria uma terceira
versão divergente e quebraria o manifesto vivo.

## 3. PROCEDIMENTO DE RECUPERAÇÃO (executar em ambiente COM shell)

O workspace GoSkip não executa shell, portanto a varredura do histórico deve
ser feita pelo operador (ou numa execução com shell disponível).

### 3.1. Localizar o commit que contém o blob canônico

```bash
# Caminho atual (e o caminho antigo, por garantia):
for CAMINHO in docs/fase1/NOVO_PAINEL/painel-mentor.html docs/fase1/painel-mentor.html; do
  echo "== $CAMINHO =="
  git rev-list --all | while read c; do
    if git cat-file -e "$c:$CAMINHO" 2>/dev/null; then
      H=$(git cat-file -p "$c:$CAMINHO" | sha256sum | awk '{print $1}')
      [ "$H" = "2c212e57f1c07fd80f5e988b56b08be539a763670d17bdfc199a32ba15cc8241" ] \
        && echo "ACHOU: $c ($CAMINHO)"
    fi
  done
done
```

Prioridade de varredura: tags/commits das versões v0.0.50, v0.0.51 e v0.0.52
e seus vizinhos imediatos. O blob existia no workspace na época do v0.0.52
(oráculo 0016 o mediu sobre os bytes servidos).

### 3.2. Identificar a causa da regressão

```bash
git log --follow -p -- docs/fase1/NOVO_PAINEL/painel-mentor.html | less
git log --all --format='%h %ad %s' --date=iso \
  -- docs/fase1/NOVO_PAINEL/painel-mentor.html docs/fase1/painel-mentor.html
```

O commit da regressão é o primeiro, a partir do mais recente, cujo diff
substitui o conteúdo `2c212e57` pelo mock (o mock inicia com a seção
"Referência Visual Aprovada"). **Registrar o hash desse commit no relatório.**

### 3.3. Restaurar o blob nos DOIS caminhos (byte-exato)

```bash
COMMIT="<hash encontrado em 3.1>"
git show "$COMMIT:docs/fase1/NOVO_PAINEL/painel-mentor.html" \
  > docs/fase1/NOVO_PAINEL/painel-mentor.html
cp docs/fase1/NOVO_PAINEL/painel-mentor.html \
   public/docs/fase1/NOVO_PAINEL/painel-mentor.html
```

Sem BOM, sem mudança de quebras de linha (`git show` emite os bytes do blob;
NÃO abrir e salvar num editor que normalize CRLF/EOF).

### 3.4. Verificação final obrigatória

```bash
sha256sum docs/fase1/NOVO_PAINEL/painel-mentor.html \
          public/docs/fase1/NOVO_PAINEL/painel-mentor.html
# Ambos devem imprimir:
# 2c212e57f1c07fd80f5e988b56b08be539a763670d17bdfc199a32ba15cc8241
stat -c '%s %n' docs/fase1/NOVO_PAINEL/painel-mentor.html \
                public/docs/fase1/NOVO_PAINEL/painel-mentor.html
# Ambos devem imprimir: 63830
```

Se o hash NÃO bater: PARAR, não commitar, voltar à 3.1. Nunca editar o
arquivo para "fechar" o hash.

### 3.5. Pós-publicação

1. Commit e publicação da versão no workspace.
2. Reexecutar o oráculo (`0016` grava sempre o valor MEDIDO; após a
   restauração os registros `0016_PAINEL_*` voltam a mostrar
   `2c212e57...8241` / 63830 e `IGUAIS=1`).
3. Na aba "Fase 1 — Entregáveis" da prévia, usar "Recalcular hashes"
   (Web Crypto) e conferir contra `sha256sum` na VPS.
4. Reexecutar `testar-fase1-vps.sh estatico` na VPS — o passo 1/5 do painel
   volta a passar (`HASH_ESPERADO_PAINEL` já é `2c212e57...8241`).

## 4. REGISTRO DE EXECUÇÃO DESTA ABORDAGEM

- **2026-11-29:** varredura do histórico NÃO pôde ser executada neste
  ambiente (workspace GoSkip sem shell; `.git/objects` ilegível sem
  `git cat-file`). Nenhum arquivo do painel foi escrito, conforme o
  protocolo acima (§2 e §3.4: sem blob verificado, sem escrita). Este
  documento registra o procedimento completo para a execução que tiver
  shell disponível. Causa da regressão (commit exato) e origem do blob
  (commit recuperado) permanecem PENDENTES de registro — ver §3.1/§3.2.
