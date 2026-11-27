/// <reference path="pb_data/types.d.ts" />
/**
 * 0005_oraculo_linhas.js — Reemite o relatório do oráculo em linhas separadas.
 *
 * Lê o campo `stream_hash` do registro de auditoria (populado pela migração
 * 0004_servido_sha256.js com os hashes dos bytes servidos pela prévia) e
 * imprime CADA LINHA do relatório como um console.log separado, para não
 * truncar na exibição. Nenhum valor é inventado: apenas reexibe o que o
 * oráculo calculou sobre bytes reais.
 */
migrate(
  (app) => {
    const registro = app.findFirstRecordByData('users', 'email', 'audit_fase1@example.com')
    const relatorio = registro.getString('stream_hash') || ''
    const linhas = relatorio.split('\n')
    console.log('[0005_oraculo] total de linhas: ' + linhas.length)
    for (const linha of linhas) {
      console.log('[0005_oraculo] ' + linha)
    }
  },
  (app) => {},
)
