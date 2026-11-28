/// <reference path="../pb_data/types.d.ts" />
/**
 * 0009_oraculo_stream_videopath.js — ORÁCULO PÓS-CORREÇÃO video_url → video_path
 *
 * Correção autorizada pelo operador: o stream.js candidato da Fase 1 usava a
 * coluna inexistente `video_url` (erro real da Camada 2 na VPS:
 * 'column "video_url" does not exist'). A query foi corrigida para usar apenas
 * colunas reais de `aulas` (video_path).
 *
 * Este oráculo busca os BYTES REAIS do stream.js corrigido servido pela URL
 * pública da prévia, calcula o SHA-256 REAL (bruto e variantes de
 * normalização), faz a PROVA DE SINTAXE compilando o módulo no JSVM
 * (equivalente de `node --check` — compila sem executar) e grava o relatório
 * no campo `stream_hash` do registro de auditoria.
 *
 * Nenhum valor é inventado: todo hash gravado vem de cálculo real sobre bytes
 * concretos servidos pela prévia.
 */
migrate(
  (app) => {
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

    // Prova de sintaxe: compila o módulo CommonJS no JSVM sem executar o corpo
    // (o corpo de `new Function` é analisado na construção). Equivalente a
    // `node --check` para o propósito de validação aqui.
    let sintaxe = 'OK'
    try {
      new Function('require', 'module', 'exports', '__dirname', '__filename', texto)
    } catch (erroSintaxe) {
      sintaxe = 'ERRO: ' + erroSintaxe
    }

    const relatorio =
      'ARQUIVO=docs/fase1/stream.js\n' +
      'SERVIDO_BRUTO=' +
      $security.sha256(bytes) +
      '\n' +
      'SERVIDO_LF=' +
      $security.sha256(lf) +
      '\n' +
      'SERVIDO_SEMBOMLF=' +
      $security.sha256(semBomLf) +
      '\n' +
      'TAMANHO_BYTES=' +
      bytes.length +
      '\n' +
      'CONTEM_VIDEO_URL=' +
      (temVideoUrl ? '1 (FALHA)' : '0 (OK)') +
      '\n' +
      'CONTEM_VIDEO_PATH=' +
      (temVideoPath ? '1 (OK)' : '0 (FALHA)') +
      '\n' +
      'SINTAXE=' +
      sintaxe +
      '\n' +
      'CR0=' +
      (texto.indexOf('\r') === -1 ? '1' : '0') +
      '\n' +
      'BOM=' +
      (texto.charCodeAt(0) === 0xfeff ? '1' : '0') +
      '\n' +
      'FIMNL=' +
      (texto.length > 0 && texto.charCodeAt(texto.length - 1) === 10 ? '1' : '0')

    const users = app.findCollectionByNameOrId('users')
    let registro
    try {
      registro = app.findFirstRecordByData('users', 'email', 'audit_fase1@example.com')
    } catch (_) {
      registro = new Record(users)
      registro.setEmail('audit_fase1@example.com')
      registro.setPassword('AuditoriaFase1#123')
      registro.setVerified(true)
      registro.set('name', 'Audit Hash')
    }
    registro.set('name', 'Audit Hash')
    registro.set('stream_hash', relatorio)
    app.save(registro)

    const linhas = relatorio.split('\n')
    for (const linha of linhas) {
      console.log('[0009_oraculo] ' + linha)
    }
  },
  (app) => {},
)
