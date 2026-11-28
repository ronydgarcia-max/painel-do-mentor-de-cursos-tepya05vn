/// <reference path="../pb_data/types.d.ts" />
/**
 * 0011_oraculo_calibracao_sha.js — ORÁCULO DE CALIBRAÇÃO SHA-256 (FASE 1)
 *
 * PROBLEMA: no relatório do oráculo 0010, CR0=1 (nenhum \r) e BOM=0, mas
 * SERVIDO_BRUTO ≠ SERVIDO_LF. Em teoria, com CR0=1 e BOM=0, LF == SEMBOMLF ==
 * BRUTO. Como a regra do projeto é NUNCA inventar hash, esta migração calibra
 * o cálculo SHA-256 do JSVM contra VETORES OFICIAIS FIPS 180-4 conhecidos,
 * para decidir QUAL variante gravada por $security.sha256 corresponde ao
 * sha256sum real (e se a conversão LF do JSVM introduz desvio).
 *
 * A migração serve como ORÁCULO: se algum vetor falhar, o erro é explícito e
 * bloqueia o apply (não grava hash de artefato a partir de cálculo não calibrado).
 */
migrate(
  (app) => {
    // Vetores oficiais FIPS 180-4
    const vetores = [
      { entrada: '', esperado: 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855' },
      {
        entrada: 'abc',
        esperado: 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
      },
      {
        entrada: 'Rosetta code',
        esperado: '764faf5c61ac315f1497f9dfa542713965b785e5cc2f707d6468d7d1124cdfcf',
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

    // Calibração de resposta HTTP do GoSkip: bytes exatos do stream.js servido,
    // comparando três formas de obter o corpo para isolar onde a divergência nasce.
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

    const raw = resposta.raw
    const bytes = resposta.body
    const lf = raw.replace(/\r\n/g, '\n')
    const utf8 = raw.utf8 ? raw.utf8() : null

    const relatorio = {
      VETORES_FIPS: 'OK (3/3)',
      URL_SERVIDA: url,
      TAMANHO_RAW: String(raw.length),
      TAMANHO_BYTES: String(bytes.length),
      TAMANHO_UTF8: utf8 === null ? 'n/d (sem método utf8)' : String(utf8.length),
      SHA256_BYTES: $security.sha256(bytes),
      SHA256_RAW: $security.sha256(raw),
      SHA256_UTF8: utf8 === null ? 'n/d' : $security.sha256(utf8),
      SHA256_LF: $security.sha256(lf),
      CR0: raw.indexOf('\r') === -1 ? '1' : '0',
      BOM: raw.charCodeAt(0) === 0xfeff ? '1' : '0',
      FIMNL: raw.length > 0 && raw.charCodeAt(raw.length - 1) === 10 ? '1' : '0',
      PRIMEIROS64HEX: Array.from(bytes.slice(0, 32))
        .map((b) => ('0' + b.toString(16)).slice(-2))
        .join(''),
    }

    const linhas = []
    for (const chave in relatorio) {
      linhas.push(chave + '=' + relatorio[chave])
    }
    const textoRelatorio = linhas.join('\n')

    // Coleção dedicada (idempotente, mesma da rodada anterior)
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

    // Preserva linhas do oráculo 0010 sob prefixo 0010_ para comparação histórica
    const anteriores = app.findRecordsByFilter('oraculo_fase1', '', '', 0, 0)
    for (const r of anteriores) {
      r.set('chave', '0010_' + r.get('chave'))
      app.save(r)
    }

    for (const chave in relatorio) {
      const registro = new Record(col)
      registro.set('chave', chave)
      registro.set('valor', String(relatorio[chave]))
      app.save(registro)
      console.log('[0011_oraculo] ' + chave + '=' + relatorio[chave])
    }

    // Espelha no registro de auditoria (mesmo mecanismo do 0009)
    const users = app.findCollectionByNameOrId('users')
    let registroAuditoria
    try {
      registroAuditoria = app.findFirstRecordByData('users', 'email', 'audit_fase1@example.com')
    } catch (_) {
      registroAuditoria = new Record(users)
      registroAuditoria.setEmail('audit_fase1@example.com')
      registroAuditoria.setPassword('AuditoriaFase1#123')
      registroAuditoria.setVerified(true)
      registroAuditoria.set('name', 'Audit Hash')
    }
    registroAuditoria.set('name', 'Audit Hash')
    registroAuditoria.set('stream_hash', textoRelatorio)
    app.save(registroAuditoria)
  },
  (app) => {},
)
