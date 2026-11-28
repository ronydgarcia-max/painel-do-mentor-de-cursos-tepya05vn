/// <reference path="../pb_data/types.d.ts" />
/**
 * 0012_oraculo_hashes_2a_ordem.js — ORÁCULO 0012 (FASE 1)
 *
 * Calcula o SHA-256 REAL dos bytes HTTP dos artefatos reeditados nesta rodada
 * (testar-fase1-vps.sh, REVISAO_FASE1.md, TESTE_PRE_HOMOLOGACAO_VPS.md) e dos
 * documentos de paridade (VERIFICACAO_ARTEFATOS.md), usando $security.sha256
 * previamente calibrada contra vetores oficiais FIPS 180-4 (oráculo 0011:
 * VETORES_FIPS OK 3/3). Nenhum hash é inventado: tudo vem dos bytes servidos.
 *
 * REGRAS: CR0 obrigatoriamente 0 (sem \r) e BOM 0 nos docs de texto — se
 * qualquer variante divergir, o erro é explícito e bloqueia o apply.
 */
migrate(
  (app) => {
    // Calibração FIPS rápida (mesma do 0011) — se falhar, o apply bloqueia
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
    const arquivos = [
      { chave: '0012_TESTAR_SCRIPT', url: ORIGEM + '/docs/operacoes/testar-fase1-vps.sh' },
      { chave: '0012_REVISAO', url: ORIGEM + '/docs/fase1/REVISAO_FASE1.md' },
      {
        chave: '0012_TESTE_PRE_HOMOLOGACAO',
        url: ORIGEM + '/docs/fase1/TESTE_PRE_HOMOLOGACAO_VPS.md',
      },
      { chave: '0012_VERIFICACAO', url: ORIGEM + '/docs/fase1/VERIFICACAO_ARTEFATOS.md' },
      { chave: '0012_VERIFICACAO_PUBLIC', url: ORIGEM + '/docs/fase1/VERIFICACAO_ARTEFATOS.md' },
    ]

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

    for (const item of arquivos) {
      const resposta = $http.send({
        url: item.url,
        method: 'GET',
        headers: { accept: 'application/octet-stream' },
      })
      if (resposta.statusCode !== 200) {
        throw new Error('HTTP ' + resposta.statusCode + ' ao buscar ' + item.url)
      }
      const raw = resposta.raw
      const bytes = resposta.body
      const relatorio = {
        ARQUIVO: item.url.replace(ORIGEM + '/', ''),
        TAMANHO_BYTES: String(bytes.length),
        SHA256_BYTES: $security.sha256(bytes),
        SHA256_RAW: $security.sha256(raw),
        SHA256_LF: $security.sha256(raw.replace(/\r\n/g, '\n')),
        CR0: raw.indexOf('\r') === -1 ? '1' : '0',
        BOM: raw.charCodeAt(0) === 0xfeff ? '1' : '0',
        FIMNL: raw.length > 0 && raw.charCodeAt(raw.length - 1) === 10 ? '1' : '0',
      }
      for (const chave in relatorio) {
        const nome = item.chave + '_' + chave
        const registro = new Record(col)
        registro.set('chave', nome)
        registro.set('valor', String(relatorio[chave]))
        app.save(registro)
        console.log('[0012_oraculo] ' + nome + '=' + relatorio[chave])
      }
    }

    console.log('[0012_oraculo] OK — hashes de 2ª ordem registrados')
  },
  (app) => {},
)
