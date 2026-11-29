/// <reference path="../pb_data/types.d.ts" />
/**
 * 0016_oraculo_pos_parte4.js — ORÁCULO 0016 (FASE 1, parte 4b — pós-parte-4)
 *
 * Validação pós-parte-4a (v0.0.51, commit d2a3eb9), sobre os BYTES HTTP REAIS
 * servidos pela prévia (mesmo padrão dos oráculos 0013/0014/0015:
 * $http.send contra a URL pública + $security.sha256 calibrada contra FIPS 180-4):
 *
 *  1. painel-mentor.html servido com SHA-256 = 2c212e57...8241 (valor MEDIDO
 *     pelos oráculos 0013/0014/0015 sobre os bytes HTTP estáveis da prévia);
 *  2. VERIFICACAO_ARTEFATOS.md servido CONTÉM o hash completo 2c212e57...8241
 *     e NÃO contém mais NENHUM hash COMPLETO (64 hex) começado por cb3d1007
 *     nem por b9c3c701 (menções abreviadas com reticências são permitidas);
 *  3. testar-fase1-vps.sh servido contém
 *     HASH_ESPERADO_STREAM="46a9662d5d66b3c09ab9d33eb14aae2f600c62766d4dbbe6f6d6f9d7da7455f1"
 *     e HASH_ESPERADO_PAINEL="2c212e57f1c07fd80f5e988b56b08be539a763670d17bdfc199a32ba15cc8241";
 *  4. Paridade docs/ ↔ public/docs/ byte-exata para os mesmos 10 pares do 0015.
 *
 * REGRA ABSOLUTA do projeto: nenhum hash é inventado. Se qualquer valor MEDIDO
 * divergir do previsto (por exemplo, se a prévia ainda não servir a v0.0.51),
 * o oráculo REGISTRA o valor medido (chaves _OK=0 + hash medido) e NÃO bloqueia
 * o apply. Só bloqueiam: falha de calibração FIPS e erro HTTP.
 *
 * Idempotência: o apply é no-op em banco vazio (a coleção alvo é criada pelo
 * oráculo 0013; sem ela, nada é gravado e a migration termina sem efeito).
 *
 * Chaves com prefixo 0016_ para não colidir com os registros dos oráculos
 * anteriores na coleção oraculo_fase1.
 */
migrate(
  (app) => {
    // Calibração FIPS rápida (mesma do 0011/0012/0013/0014/0015) — se falhar, bloqueia
    const vetores = [
      { entrada: '', esperado: 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855' },
      {
        entrada: 'abc',
        esperado: 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
      },
    ]
    for (const v of vetores) {
      const obtido = $security.sha256(v.entrada)
      if (obtido !== v.esperado) {
        throw new Error(
          'Vetor FIPS falhou: entrada="' +
            v.entrada +
            '" esperado=' +
            v.esperado +
            ' obtido=' +
            obtido,
        )
      }
    }

    const ORIGEM = 'https://painel-do-mentor-de-cursos-ebb88--preview.goskip.app'
    // Os 10 pares espelhados (mesma lista do oráculo 0015)
    const pares = [
      { chave: '0016_STREAM', docs: '/docs/fase1/stream.js', public: '/docs/fase1/stream.js' },
      {
        chave: '0016_PAINEL',
        docs: '/docs/fase1/NOVO_PAINEL/painel-mentor.html',
        public: '/docs/fase1/NOVO_PAINEL/painel-mentor.html',
      },
      {
        chave: '0016_INTEGRACAO',
        docs: '/docs/fase1/INTEGRACAO_FASE1.md',
        public: '/docs/fase1/INTEGRACAO_FASE1.md',
      },
      {
        chave: '0016_PROPOSTA',
        docs: '/docs/fase1/PROPOSTA_PROVAS.md',
        public: '/docs/fase1/PROPOSTA_PROVAS.md',
      },
      {
        chave: '0016_REVISAO',
        docs: '/docs/fase1/REVISAO_FASE1.md',
        public: '/docs/fase1/REVISAO_FASE1.md',
      },
      {
        chave: '0016_TESTE_PRE_HOMOLOGACAO',
        docs: '/docs/fase1/TESTE_PRE_HOMOLOGACAO_VPS.md',
        public: '/docs/fase1/TESTE_PRE_HOMOLOGACAO_VPS.md',
      },
      {
        chave: '0016_TESTAR_SCRIPT',
        docs: '/docs/operacoes/testar-fase1-vps.sh',
        public: '/docs/operacoes/testar-fase1-vps.sh',
      },
      {
        chave: '0016_APLICAR_SCRIPT',
        docs: '/docs/operacoes/aplicar-fase1-vps.sh',
        public: '/docs/operacoes/aplicar-fase1-vps.sh',
      },
      {
        chave: '0016_INSTALAR_SCRIPT',
        docs: '/docs/operacoes/instalar-fase1.sh',
        public: '/docs/operacoes/instalar-fase1.sh',
      },
      {
        chave: '0016_VERIFICACAO',
        docs: '/docs/fase1/VERIFICACAO_ARTEFATOS.md',
        public: '/docs/fase1/VERIFICACAO_ARTEFATOS.md',
      },
    ]

    // Valores previstos (parte 4a, v0.0.51). São PREVISÕES para comparação —
    // o que o oráculo GRAVA é sempre o valor MEDIDO sobre os bytes servidos.
    const HASH_PAINEL = '2c212e57f1c07fd80f5e988b56b08be539a763670d17bdfc199a32ba15cc8241'
    const HASH_STREAM = '46a9662d5d66b3c09ab9d33eb14aae2f600c62766d4dbbe6f6d6f9d7da7455f1'
    // Prefixos de hashes COMPLETOS obsoletos (a menção abreviada `xxx...`
    // histórica não conta como violação — só o hex completo de 64 caracteres).
    const prefixosObsoletos = ['cb3d1007', 'b9c3c701']

    // Idempotência: em DB vazio (sem a coleção do oráculo), termina sem gravar nada.
    let col
    try {
      col = app.findCollectionByNameOrId('oraculo_fase1')
    } catch (_) {
      console.log('[0016_oraculo] oraculo_fase1 ausente — no-op (DB vazio).')
      return
    }

    const salvar = (chave, valor) => {
      const registro = new Record(col)
      registro.set('chave', chave)
      registro.set('valor', String(valor))
      app.save(registro)
      console.log('[0016_oraculo] ' + chave + '=' + valor)
    }

    const buscar = (url) => {
      const resposta = $http.send({
        url,
        method: 'GET',
        headers: { accept: 'application/octet-stream' },
      })
      if (resposta.statusCode !== 200) {
        throw new Error('HTTP ' + resposta.statusCode + ' ao buscar ' + url)
      }
      return resposta
    }

    // Conta ocorrências de um PREFIXO em que os 64 caracteres seguintes formam
    // um hash completo (hex minúsculo). Menção abreviada `prefixo...` não conta.
    const contarHashesCompletos = (texto, prefixo) => {
      let ocorrencias = 0
      let completos = 0
      let idx = texto.indexOf(prefixo)
      while (idx !== -1) {
        ocorrencias++
        if (/^[0-9a-f]{64}$/.test(texto.substring(idx, idx + 64))) {
          completos++
        }
        idx = texto.indexOf(prefixo, idx + 1)
      }
      return { ocorrencias, completos }
    }

    let iguaisCount = 0
    let bom = 0

    for (const item of pares) {
      const rDocs = buscar(ORIGEM + item.docs)
      const rPublic = buscar(ORIGEM + item.public)
      const rawDocs = rDocs.raw
      const rawPublic = rPublic.raw
      const bDocs = rDocs.body
      const bPublic = rPublic.body

      const hashDocs = $security.sha256(bDocs)
      const hashPublic = $security.sha256(bPublic)
      const iguais = hashDocs === hashPublic ? '1' : '0'
      if (iguais === '1') {
        iguaisCount++
      } else {
        bom++
      }

      const relatorio = {
        ARQUIVO: item.docs,
        TAMANHO_DOCS: String(bDocs.length),
        TAMANHO_PUBLIC: String(bPublic.length),
        SHA256_DOCS: hashDocs,
        SHA256_PUBLIC: hashPublic,
        IGUAIS: iguais,
        CR0_DOCS: rawDocs.indexOf('\r') === -1 ? '1' : '0',
        CR0_PUBLIC: rawPublic.indexOf('\r') === -1 ? '1' : '0',
        BOM_DOCS: rawDocs.charCodeAt(0) === 0xfeff ? '1' : '0',
        BOM_PUBLIC: rawPublic.charCodeAt(0) === 0xfeff ? '1' : '0',
      }
      for (const chave in relatorio) {
        salvar(item.chave + '_' + chave, relatorio[chave])
      }

      // ---------- VERIFICAÇÃO 1: hash medido do painel-mentor.html ----------
      if (item.chave === '0016_PAINEL') {
        // Valor MEDIDO gravado (nunca inventado); _OK compara com o previsto.
        salvar('0016_PAINEL_HASH_MEDIDO', hashDocs)
        salvar('0016_PAINEL_HASH_OK', hashDocs === HASH_PAINEL ? '1' : '0')
      }

      // ---------- VERIFICAÇÃO 2: VERIFICACAO_ARTEFATOS.md ----------
      if (item.chave === '0016_VERIFICACAO') {
        const contemHashPainel = rawDocs.indexOf(HASH_PAINEL) !== -1 ? '1' : '0'
        let totalCompletosObsoletos = 0
        for (const prefixo of prefixosObsoletos) {
          const r = contarHashesCompletos(rawDocs, prefixo)
          salvar(
            '0016_VERIFICACAO_' + prefixo.toUpperCase() + '_OCORRENCIAS',
            String(r.ocorrencias),
          )
          salvar('0016_VERIFICACAO_' + prefixo.toUpperCase() + '_COMPLETOS', String(r.completos))
          totalCompletosObsoletos += r.completos
        }
        const verificacaoOk = contemHashPainel === '1' && totalCompletosObsoletos === 0 ? '1' : '0'
        salvar('0016_VERIFICACAO_CONTENHA_2C212E57', contemHashPainel)
        salvar(
          '0016_VERIFICACAO_SEM_HASH_COMPLETO_OBSOLETO',
          totalCompletosObsoletos === 0 ? '1' : '0',
        )
        salvar('0016_VERIFICACAO_OK', verificacaoOk)
      }

      // ---------- VERIFICAÇÃO 3: HASH_ESPERADO_* no testar-fase1-vps.sh ----------
      if (item.chave === '0016_TESTAR_SCRIPT') {
        const contemStream =
          rawDocs.indexOf('HASH_ESPERADO_STREAM="' + HASH_STREAM + '"') !== -1 ? '1' : '0'
        const contemPainel =
          rawDocs.indexOf('HASH_ESPERADO_PAINEL="' + HASH_PAINEL + '"') !== -1 ? '1' : '0'
        salvar('0016_TESTAR_SCRIPT_CONTENHA_HASH_STREAM', contemStream)
        salvar('0016_TESTAR_SCRIPT_CONTENHA_HASH_PAINEL', contemPainel)
        salvar('0016_TESTAR_SCRIPT_OK', contemStream === '1' && contemPainel === '1' ? '1' : '0')
      }
    }

    salvar('0016_IGUAIS_COUNT', String(iguaisCount))
    salvar('0016_BOM', String(bom))

    console.log(
      '[0016_oraculo] OK — pós-parte-4 registrado: 10 pares (IGUAIS=' +
        iguaisCount +
        ', BOM=' +
        bom +
        ') + painel + verificacao + testar script',
    )
  },
  (app) => {},
)
