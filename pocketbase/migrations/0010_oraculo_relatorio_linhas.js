/// <reference path="../pb_data/types.d.ts" />
/**
 * 00010_oraculo_relatorio_linhas.js — ORÁCULO FASE 1 (relatório linha a linha)
 *
 * Repete a prova do oráculo 0009 sobre os bytes REAIS do stream.js corrigido
 * (video_url → video_path) servidos pela URL pública da prévia e grava o
 * relatório em registros individuais na coleção `oraculo_fase1` (uma linha do
 * relatório por registro), para leitura integral sem truncamento.
 *
 * Nenhum valor é inventado: todo hash gravado vem de cálculo real ($security.sha256)
 * sobre bytes concretos servidos pela prévia.
 */
migrate(
  (app) => {
    // 1. Coleção dedicada (idempotente)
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

    // 2. Busca os bytes reais servidos pela prévia
    const ORIGEM = 'https://painel-do-mentor-de-cursos-ebb88--preview.goskip.app'
    const url = ORIGEM + '/docs/fase1/stream.js'
    const resposta = $http.send({
      url: url,
      method: 'GET',
      headers: { accept: 'application/octet-stream' },
    })
    if (resposta.statusCode !== 200) {
      throw new Error('HTTP ' + resposta.statusCode + ' ao buscar ' + url)
    }

    const texto = resposta.raw
    const bytes = resposta.body
    const lf = texto.replace(/\r\n/g, '\n')
    const semBomLf = texto.charCodeAt(0) === 0xfeff ? lf.slice(1) : lf

    const temVideoUrl = texto.indexOf('video_url') !== -1
    const temVideoPath = texto.indexOf('video_path') !== -1

    // 3. Prova de sintaxe (compila o módulo sem executar — equivalente a node --check)
    let sintaxe = 'OK'
    try {
      new Function('require', 'module', 'exports', '__dirname', '__filename', texto)
    } catch (erroSintaxe) {
      sintaxe = 'ERRO: ' + erroSintaxe
    }

    const relatorio = {
      ARQUIVO: 'docs/fase1/stream.js',
      URL_SERVIDA: url,
      SERVIDO_BRUTO: $security.sha256(bytes),
      SERVIDO_LF: $security.sha256(lf),
      SERVIDO_SEMBOMLF: $security.sha256(semBomLf),
      TAMANHO_BYTES: String(bytes.length),
      CONTEM_VIDEO_URL: temVideoUrl ? '1 (FALHA)' : '0 (OK)',
      CONTEM_VIDEO_PATH: temVideoPath ? '1 (OK)' : '0 (FALHA)',
      SINTAXE: sintaxe,
      CR0: texto.indexOf('\r') === -1 ? '1' : '0',
      BOM: texto.charCodeAt(0) === 0xfeff ? '1' : '0',
      FIMNL: texto.length > 0 && texto.charCodeAt(texto.length - 1) === 10 ? '1' : '0',
    }

    // 4. Grava uma linha por registro (substitui relatório anterior)
    const antigos = app.findRecordsByFilter('oraculo_fase1', '', '', 0, 0)
    for (const r of antigos) {
      app.delete(r)
    }
    for (const chave in relatorio) {
      const registro = new Record(col)
      registro.set('chave', chave)
      registro.set('valor', String(relatorio[chave]))
      app.save(registro)
      console.log('[0010_oraculo] ' + chave + '=' + relatorio[chave])
    }
  },
  (app) => {
    try {
      const col = app.findCollectionByNameOrId('oraculo_fase1')
      app.delete(col)
    } catch (_) {}
  },
)
