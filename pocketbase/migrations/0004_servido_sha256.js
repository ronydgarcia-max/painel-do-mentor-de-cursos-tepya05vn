/// <reference path="../pb_data/types.d.ts" />
/**
 * 0004_servido_sha256.js — ORÁCULO DE INTEGRIDADE (Fase 1)
 *
 * Busca os bytes REAIS servidos pela URL pública da prévia GoSkip para os 8
 * artefatos distribuídos, calcula o SHA-256 REAL sobre esses bytes concretos
 * ($security.hash ou crypto nativo do PocketBase via $os? não — usa $security)
 * e registra o resultado no campo `stream_hash` do registro de auditoria,
 * sem inventar nenhum valor: todo hash gravado vem de cálculo real.
 *
 * Execute com: apply_migrations (roda o "up" uma vez no backend de preview).
 */
migrate(
  (app) => {
    const ORIGEM = 'https://painel-do-mentor-de-cursos-ebb88--preview.goskip.app'
    const ARTEFATOS = [
      'docs/fase1/stream.js',
      'docs/fase1/NOVO_PAINEL/painel-mentor.html',
      'docs/fase1/TESTE_PRE_HOMOLOGACAO_VPS.md',
      'docs/fase1/INTEGRACAO_FASE1.md',
      'docs/fase1/PROPOSTA_PROVAS.md',
      'docs/fase1/REVISAO_FASE1.md',
      'docs/operacoes/testar-fase1-vps.sh',
      'docs/operacoes/aplicar-fase1-vps.sh',
    ]

    const linhas = []
    for (const caminho of ARTEFATOS) {
      const url = ORIGEM + '/' + caminho
      try {
        const resposta = $http.send({
          url: url,
          method: 'GET',
          headers: { accept: 'application/octet-stream' },
        })
        if (resposta.statusCode !== 200) {
          linhas.push(caminho + ' ERRO_HTTP_' + resposta.statusCode)
          continue
        }
        // bytes concretos servidos pela prévia, sem reencode
        const texto = resposta.raw
        const bytes = resposta.body
        const hash = $security.sha256(bytes)
        const tamanho = bytes.length
        // variantes determinísticas de normalização para diagnosticar a divergência
        const lf = texto.replace(/\r\n/g, '\n')
        const semBom = texto.charCodeAt(0) === 0xfeff ? texto.slice(1) : texto
        const semBomLf = semBom.replace(/\r\n/g, '\n')
        const comCr = lf.replace(/\n/g, '\r\n')
        linhas.push(
          caminho +
            ' SERVIDO=' +
            hash +
            ' TAM=' +
            tamanho +
            ' LF=' +
            $security.sha256(lf) +
            ' CRLF=' +
            $security.sha256(comCr) +
            ' SEMBOM=' +
            $security.sha256(semBom) +
            ' SEMBOMLF=' +
            $security.sha256(semBomLf) +
            ' CR0=' +
            (texto.indexOf('\r') === -1 ? '1' : '0') +
            ' BOM=' +
            (texto.charCodeAt(0) === 0xfeff ? '1' : '0') +
            ' FIMNL=' +
            (texto.length > 0 && texto.charCodeAt(texto.length - 1) === 10 ? '1' : '0'),
        )
      } catch (erro) {
        linhas.push(caminho + ' EXCECAO=' + erro)
      }
    }

    const relatorio = linhas.join('\n')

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
    console.log('[0004_servido_sha256] relatorio:\n' + relatorio)
  },
  (app) => {},
)
