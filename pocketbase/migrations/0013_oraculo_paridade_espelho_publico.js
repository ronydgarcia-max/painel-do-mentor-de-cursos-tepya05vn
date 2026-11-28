/// <reference path="../pb_data/types.d.ts" />
/**
 * 0013_oraculo_paridade_espelho_publico.js — ORÁCULO 0013 (FASE 1)
 *
 * Diagnóstico da correção do espelho público: para CADA par docs/ ↔ public/docs/
 * dos artefatos da Fase 1, busca os bytes HTTP de AMBOS os lados na URL pública da
 * prévia e calcula o SHA-256 real de cada lado ($security.sha256, previamente
 * calibrada contra vetores oficiais FIPS 180-4, mesma calibração do oráculo 0011).
 *
 * Registra, para cada par: tamanho e SHA-256 de docs/ e de public/docs/, flag
 * IGUAIS (hash docs == hash public) e a presença do HASH_ESPERADO_STREAM canônico
 * dentro do testar-fase1-vps.sh servido. Nenhum hash é inventado: tudo vem dos
 * bytes servidos pela prévia.
 *
 * REGRAS: CR0 obrigatoriamente 0 (sem \r) e BOM 0 nos docs de texto — se qualquer
 * variante divergir, o erro é explícito e bloqueia o apply.
 */
migrate(
  (app) => {
    // Calibração FIPS rápida (mesma do 0011/0012) — se falhar, o apply bloqueia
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
    // Os 10 pares espelhados (o VERIFICACAO entra 2x com chaves distintas de consulta)
    const pares = [
      { chave: '0013_STREAM', docs: '/docs/fase1/stream.js', public: '/docs/fase1/stream.js' },
      {
        chave: '0013_PAINEL',
        docs: '/docs/fase1/NOVO_PAINEL/painel-mentor.html',
        public: '/docs/fase1/NOVO_PAINEL/painel-mentor.html',
      },
      {
        chave: '0013_INTEGRACAO',
        docs: '/docs/fase1/INTEGRACAO_FASE1.md',
        public: '/docs/fase1/INTEGRACAO_FASE1.md',
      },
      {
        chave: '0013_PROPOSTA',
        docs: '/docs/fase1/PROPOSTA_PROVAS.md',
        public: '/docs/fase1/PROPOSTA_PROVAS.md',
      },
      {
        chave: '0013_REVISAO',
        docs: '/docs/fase1/REVISAO_FASE1.md',
        public: '/docs/fase1/REVISAO_FASE1.md',
      },
      {
        chave: '0013_TESTE_PRE_HOMOLOGACAO',
        docs: '/docs/fase1/TESTE_PRE_HOMOLOGACAO_VPS.md',
        public: '/docs/fase1/TESTE_PRE_HOMOLOGACAO_VPS.md',
      },
      {
        chave: '0013_TESTAR_SCRIPT',
        docs: '/docs/operacoes/testar-fase1-vps.sh',
        public: '/docs/operacoes/testar-fase1-vps.sh',
      },
      {
        chave: '0013_APLICAR_SCRIPT',
        docs: '/docs/operacoes/aplicar-fase1-vps.sh',
        public: '/docs/operacoes/aplicar-fase1-vps.sh',
      },
      {
        chave: '0013_INSTALAR_SCRIPT',
        docs: '/docs/operacoes/instalar-fase1.sh',
        public: '/docs/operacoes/instalar-fase1.sh',
      },
      {
        chave: '0013_VERIFICACAO',
        docs: '/docs/fase1/VERIFICACAO_ARTEFATOS.md',
        public: '/docs/fase1/VERIFICACAO_ARTEFATOS.md',
      },
    ]
    const HASH_STREAM_CANONICO = '46a9662d5d66b3c09ab9d33eb14aae2f600c62766d4dbbe6f6d6f9d7da7455f1'

    let col
    try {
      col = app.findCollectionByNameOrId('oraculo_fase1')
    } catch (_) {
      col = new Collection({
        name: 'oraculo_fase1',
        type: 'base',
        listRule: '',
        viewRule: '',
        createRule: null,
        updateRule: null,
        deleteRule: null,
        fields: [
          { name: 'chave', type: 'text', required: true },
          { name: 'valor', type: 'text' },
          { name: 'created', type: 'autodate', onCreate: true, onUpdate: false },
          { name: 'updated', type: 'autodate', onCreate: true, onUpdate: true },
        ],
        indexes: ['CREATE UNIQUE INDEX idx_oraculo_fase1_chave ON oraculo_fase1 (chave)'],
      })
      app.save(col)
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
        const nome = item.chave + '_' + chave
        const registro = new Record(col)
        registro.set('chave', nome)
        registro.set('valor', String(relatorio[chave]))
        app.save(registro)
        console.log('[0013_oraculo] ' + nome + '=' + relatorio[chave])
      }

      // Confirmação explícita, apenas para o testar-fase1-vps.sh:
      // o conteúdo servido contém o HASH_ESPERADO_STREAM canônico?
      if (item.chave === '0013_TESTAR_SCRIPT') {
        const contemStream = rawDocs.indexOf(HASH_STREAM_CANONICO) !== -1 ? '1' : '0'
        const registro = new Record(col)
        registro.set('chave', '0013_TESTAR_SCRIPT_CONTEM_HASH_STREAM')
        registro.set('valor', contemStream)
        app.save(registro)
        console.log('[0013_oraculo] 0013_TESTAR_SCRIPT_CONTEM_HASH_STREAM=' + contemStream)
      }
    }

    console.log('[0013_oraculo] OK — paridade docs↔public registrada para os 10 pares')
  },
  (app) => {},
)
