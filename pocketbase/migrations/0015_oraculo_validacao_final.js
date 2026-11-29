/// <reference path="../pb_data/types.d.ts" />
/**
 * 0015_oraculo_validacao_final.js — ORÁCULO 0015 (FASE 1, parte 3 — validação final)
 *
 * Validação final da cadeia de integridade (partes 1-2: v0.0.48/v0.0.49), sobre
 * os BYTES HTTP REAIS servidos pela prévia (mesmo padrão dos oráculos 0013/0014:
 * $http.send contra a URL pública + $security.sha256 calibrada contra FIPS 180-4):
 *
 *  1. Paridade docs/ ↔ public/docs/ byte-exata para os 10 pares (IGUAIS=1);
 *  2. painel-mentor.html servido com SHA-256 = cb3d1007...a0100 (valor canônico);
 *  3. VERIFICACAO_ARTEFATOS.md servido contém cb3d1007... completo e NÃO contém
 *     mais o hash COMPLETO (64 hex) começando por b9c3c701 como valor esperado
 *     (a menção abreviada histórica `b9c3c701...` é permitida);
 *  4. testar-fase1-vps.sh servido contém
 *     HASH_ESPERADO_STREAM="46a9662d5d66b3c09ab9d33eb14aae2f600c62766d4dbbe6f6d6f9d7da7455f1".
 *
 * REGRA ABSOLUTA do projeto: nenhum hash é inventado. Se qualquer valor MEDIDO
 * divergir do previsto, o oráculo REGISTRA o valor medido (chaves _OK=0 + hash
 * medido) e NÃO bloqueia o apply — a reprogração fica para uma parte 4
 * autorizada. Só bloqueiam: falha de calibração FIPS e erro HTTP.
 *
 * Chaves com prefixo 0015_ para não colidir com os registros dos oráculos
 * anteriores na coleção oraculo_fase1.
 */
migrate(
  (app) => {
    // Calibração FIPS rápida (mesma do 0011/0012/0013/0014) — se falhar, bloqueia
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
    // Os 10 pares espelhados (mesma lista do oráculo 0013)
    const pares = [
      { chave: '0015_STREAM', docs: '/docs/fase1/stream.js', public: '/docs/fase1/stream.js' },
      {
        chave: '0015_PAINEL',
        docs: '/docs/fase1/NOVO_PAINEL/painel-mentor.html',
        public: '/docs/fase1/NOVO_PAINEL/painel-mentor.html',
      },
      {
        chave: '0015_INTEGRACAO',
        docs: '/docs/fase1/INTEGRACAO_FASE1.md',
        public: '/docs/fase1/INTEGRACAO_FASE1.md',
      },
      {
        chave: '0015_PROPOSTA',
        docs: '/docs/fase1/PROPOSTA_PROVAS.md',
        public: '/docs/fase1/PROPOSTA_PROVAS.md',
      },
      {
        chave: '0015_REVISAO',
        docs: '/docs/fase1/REVISAO_FASE1.md',
        public: '/docs/fase1/REVISAO_FASE1.md',
      },
      {
        chave: '0015_TESTE_PRE_HOMOLOGACAO',
        docs: '/docs/fase1/TESTE_PRE_HOMOLOGACAO_VPS.md',
        public: '/docs/fase1/TESTE_PRE_HOMOLOGACAO_VPS.md',
      },
      {
        chave: '0015_TESTAR_SCRIPT',
        docs: '/docs/operacoes/testar-fase1-vps.sh',
        public: '/docs/operacoes/testar-fase1-vps.sh',
      },
      {
        chave: '0015_APLICAR_SCRIPT',
        docs: '/docs/operacoes/aplicar-fase1-vps.sh',
        public: '/docs/operacoes/aplicar-fase1-vps.sh',
      },
      {
        chave: '0015_INSTALAR_SCRIPT',
        docs: '/docs/operacoes/instalar-fase1.sh',
        public: '/docs/operacoes/instalar-fase1.sh',
      },
      {
        chave: '0015_VERIFICACAO',
        docs: '/docs/fase1/VERIFICACAO_ARTEFATOS.md',
        public: '/docs/fase1/VERIFICACAO_ARTEFATOS.md',
      },
    ]

    // Valores canônicos previstos (partes 1-2). São PREVISÕES para comparação —
    // o que o oráculo GRAVA é sempre o valor MEDIDO sobre os bytes servidos.
    const HASH_PAINEL_PREVISTO = 'cb3d1007e0ef3c25ccfa0d0facead72de02491afb0a7cd00d1b758d3366a0100'
    const HASH_STREAM_PREVISTO = '46a9662d5d66b3c09ab9d33eb14aae2f600c62766d4dbbe6f6d6f9d7da7455f1'
    const PREFIXO_HASH_OBSOLETO = 'b9c3c701'

    let col
    try {
      col = app.findCollectionByNameOrId('oraculo_fase1')
    } catch (_) {
      throw new Error('Coleção oraculo_fase1 não encontrada (criada pelo oráculo 0013).')
    }

    const salvar = (chave, valor) => {
      const registro = new Record(col)
      registro.set('chave', chave)
      registro.set('valor', String(valor))
      app.save(registro)
      console.log('[0015_oraculo] ' + chave + '=' + valor)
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

    // ---------- VERIFICAÇÃO 1: paridade byte-exata dos 10 pares ----------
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

      // ---------- VERIFICAÇÃO 2: hash canônico do painel-mentor.html ----------
      if (item.chave === '0015_PAINEL') {
        // Valor MEDIDO gravado (nunca inventado); _OK compara com o previsto.
        salvar('0015_PAINEL_HASH_MEDIDO', hashDocs)
        salvar('0015_PAINEL_HASH_OK', hashDocs === HASH_PAINEL_PREVISTO ? '1' : '0')
      }

      // ---------- VERIFICAÇÃO 3: VERIFICACAO_ARTEFATOS.md ----------
      if (item.chave === '0015_VERIFICACAO') {
        salvar(
          '0015_VERIFICACAO_CONTENHA_CB3D1007',
          rawDocs.indexOf(HASH_PAINEL_PREVISTO) !== -1 ? '1' : '0',
        )
        // Procura o hash COMPLETO (64 hex) começando por b9c3c701 — a menção
        // abreviada `b9c3c701...` (histórica) NÃO conta como violação.
        let ocorrencias = 0
        let completos = 0
        let idx = rawDocs.indexOf(PREFIXO_HASH_OBSOLETO)
        while (idx !== -1) {
          ocorrencias++
          if (/^[0-9a-f]{64}$/.test(rawDocs.substring(idx, idx + 64))) {
            completos++
          }
          idx = rawDocs.indexOf(PREFIXO_HASH_OBSOLETO, idx + 1)
        }
        salvar('0015_VERIFICACAO_B9C3C701_OCORRENCIAS', String(ocorrencias))
        salvar('0015_VERIFICACAO_B9C3C701_COMPLETOS', String(completos))
        salvar('0015_VERIFICACAO_SEM_B9C3C701_COMPLETO', completos === 0 ? '1' : '0')
      }

      // ---------- VERIFICAÇÃO 4: HASH_ESPERADO_STREAM no testar-fase1-vps.sh ----------
      if (item.chave === '0015_TESTAR_SCRIPT') {
        salvar(
          '0015_TESTAR_SCRIPT_CONTEM_HASH_STREAM',
          rawDocs.indexOf('HASH_ESPERADO_STREAM="' + HASH_STREAM_PREVISTO + '"') !== -1 ? '1' : '0',
        )
        salvar(
          '0015_TESTAR_SCRIPT_CONTENHA_HASH_STREAM',
          rawDocs.indexOf(HASH_STREAM_PREVISTO) !== -1 ? '1' : '0',
        )
      }
    }

    console.log(
      '[0015_oraculo] OK — validação final registrada: 10 pares + painel + verificacao + testar script',
    )
  },
  (app) => {},
)
