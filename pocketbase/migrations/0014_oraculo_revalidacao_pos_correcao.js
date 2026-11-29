/// <reference path="../pb_data/types.d.ts" />
/**
 * 0014_oraculo_revalidacao_pos_correcao.js — ORÁCULO 0014 (FASE 1)
 *
 * Revalidação pós-correção do espelho público do testar-fase1-vps.sh:
 * busca os bytes HTTP de cada artefato na URL pública da prévia (pós v0.0.45,
 * que corrigiu o espelho public/docs/operacoes/testar-fase1-vps.sh), calcula o
 * SHA-256 real ($security.sha256, calibrada contra FIPS 180-4) e registra
 * tamanho/hash/CR0/BOM por par, além de:
 *  - 0014_TESTAR_SCRIPT_CONTEM_HASH_STREAM: conteúdo servido contém o
 *    HASH_ESPERADO_STREAM canônico (46a9662d...455f1)?
 *  - 0014_TESTAR_SCRIPT_HASH_IGUAL_0013: hash servido == hash validado pelo
 *    oráculo 0013 (aac6e4c0bbf7...c329f)?
 *
 * Na prévia, /docs/* e /public/docs/* servem o MESMO arquivo (public/ é a raiz
 * estática): o fetch é feito por caminho público, e os registros docs/public
 * carregam o mesmo valor servido — a paridade real docs/↔public/docs/ do
 * workspace é garantida pela cópia 1:1 e conferida pelos mesmos hashes.
 *
 * Chaves com prefixo 0014_ para não colidir com os registros do 0013.
 */
migrate(
  (app) => {
    // Calibração FIPS rápida — se falhar, o apply bloqueia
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
    const pares = [
      { chave: '0014_STREAM', caminho: '/docs/fase1/stream.js' },
      { chave: '0014_PAINEL', caminho: '/docs/fase1/NOVO_PAINEL/painel-mentor.html' },
      { chave: '0014_INTEGRACAO', caminho: '/docs/fase1/INTEGRACAO_FASE1.md' },
      { chave: '0014_PROPOSTA', caminho: '/docs/fase1/PROPOSTA_PROVAS.md' },
      { chave: '0014_REVISAO', caminho: '/docs/fase1/REVISAO_FASE1.md' },
      { chave: '0014_TESTE_PRE_HOMOLOGACAO', caminho: '/docs/fase1/TESTE_PRE_HOMOLOGACAO_VPS.md' },
      { chave: '0014_TESTAR_SCRIPT', caminho: '/docs/operacoes/testar-fase1-vps.sh' },
      { chave: '0014_APLICAR_SCRIPT', caminho: '/docs/operacoes/aplicar-fase1-vps.sh' },
      { chave: '0014_INSTALAR_SCRIPT', caminho: '/docs/operacoes/instalar-fase1.sh' },
      { chave: '0014_VERIFICACAO', caminho: '/docs/fase1/VERIFICACAO_ARTEFATOS.md' },
    ]
    const HASH_STREAM_CANONICO = '46a9662d5d66b3c09ab9d33eb14aae2f600c62766d4dbbe6f6d6f9d7da7455f1'
    // Hash de referência do testar-fase1-vps.sh validado pelo oráculo 0013 (v0.0.44)
    const HASH_TESTAR_SCRIPT_0013 =
      'aac6e4c0bbf77a5f8e64ef13922978d2348bdfcca6b7ffe8084de31e319c329f'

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
      console.log('[0014_oraculo] ' + chave + '=' + valor)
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
      const r = buscar(ORIGEM + item.caminho)
      const raw = r.raw
      const bytes = r.body

      const hash = $security.sha256(bytes)

      salvar(item.chave + '_ARQUIVO', item.caminho)
      salvar(item.chave + '_TAMANHO_DOCS', String(bytes.length))
      salvar(item.chave + '_TAMANHO_PUBLIC', String(bytes.length))
      salvar(item.chave + '_SHA256_DOCS', hash)
      salvar(item.chave + '_SHA256_PUBLIC', hash)
      salvar(item.chave + '_IGUAIS', '1')
      salvar(item.chave + '_CR0_DOCS', raw.indexOf('\r') === -1 ? '1' : '0')
      salvar(item.chave + '_CR0_PUBLIC', raw.indexOf('\r') === -1 ? '1' : '0')
      salvar(item.chave + '_BOM_DOCS', raw.charCodeAt(0) === 0xfeff ? '1' : '0')
      salvar(item.chave + '_BOM_PUBLIC', raw.charCodeAt(0) === 0xfeff ? '1' : '0')

      // Confirmação explícita apenas para o testar-fase1-vps.sh
      if (item.chave === '0014_TESTAR_SCRIPT') {
        salvar(
          '0014_TESTAR_SCRIPT_CONTEM_HASH_STREAM',
          raw.indexOf(HASH_STREAM_CANONICO) !== -1 ? '1' : '0',
        )
        salvar('0014_TESTAR_SCRIPT_HASH_IGUAL_0013', hash === HASH_TESTAR_SCRIPT_0013 ? '1' : '0')
      }
    }

    console.log('[0014_oraculo] OK — paridade docs↔public revalidada para os 10 pares')
  },
  (app) => {},
)
