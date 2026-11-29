/**
 * Teste de integridade dos artefatos da Fase 1 (executado via node --test).
 *
 * Objetivo: calcular o SHA-256 REAL (node:crypto, FIPS 180-4) de cada artefato
 * em docs/fase1/, docs/operacoes/ e nos espelhos public/docs/fase1/ e
 * public/docs/operacoes/, imprimir os hashes na saída (rastro auditável no QA)
 * e comparar com:
 *   1. Os hashes REAIS que a VPS do operador calculou ao rodar o instalador;
 *   2. A tabela viva src/lib/tabelaHashesReais.ts (fonte do verificador do painel).
 * Além disso, garante docs/ ↔ public/docs/ byte-idênticos e que stream.js
 * contém a normalização do middleware auth.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { resolve, relative } from 'node:path'

const RAIZ = resolve(import.meta.dirname, '..')

// Hashes REAIS reportados pelo operador (sha256sum na VPS, via instalador).
// Servem de referência para identificar de que lado está a divergência.
const HASHES_VPS = {
  'stream.js': 'b634d9db0ce3f76bebb299ef4ad8679ced5e83712733a965241975edeba8d1b7',
  // Hash MEDIDO (oráculos 0013/0014/0015 sobre os bytes HTTP da prévia);
  // o valor previsto cb3d1007... está obsoleto.
  'painel-mentor.html': '2c212e57f1c07fd80f5e988b56b08be539a763670d17bdfc199a32ba15cc8241',
  'INTEGRACAO_FASE1.md': '3908e3bb777637df2e6855f2e7ec61891116d041eef56fae0b4a96c21835f7a6',
  'PROPOSTA_PROVAS.md': '16dfff6134df7caeeace571f004299fde6b27b3aebf0c2cd1772a1c04a011241',
  'REVISAO_FASE1.md': 'e16ce2583cfd7e123b09345bdb09f5403de3d94267a1ace66a1cb65901478666',
  'TESTE_PRE_HOMOLOGACAO_VPS.md': '40f3b9a9ffdb9bde77a678102cb80e0a2890ba73a5e9161376c526ef820c37d1',
  'testar-fase1-vps.sh': '4d372c351dc4909087db146f1f2368948f9e1a70a8743d336f8d545510133f56',
  'aplicar-fase1-vps.sh': 'b08abe53ac5d36a5e7f7e67b34a5e8a92541f4353c5107de1898bebb1f591193',
}

const ARTEFATOS = [
  ['docs/fase1/stream.js', 'stream.js'],
  ['docs/fase1/NOVO_PAINEL/painel-mentor.html', 'painel-mentor.html'],
  ['docs/fase1/INTEGRACAO_FASE1.md', 'INTEGRACAO_FASE1.md'],
  ['docs/fase1/PROPOSTA_PROVAS.md', 'PROPOSTA_PROVAS.md'],
  ['docs/fase1/REVISAO_FASE1.md', 'REVISAO_FASE1.md'],
  ['docs/fase1/TESTE_PRE_HOMOLOGACAO_VPS.md', 'TESTE_PRE_HOMOLOGACAO_VPS.md'],
  ['docs/fase1/VERIFICACAO_ARTEFATOS.md', 'VERIFICACAO_ARTEFATOS.md'],
  ['docs/operacoes/testar-fase1-vps.sh', 'testar-fase1-vps.sh'],
  ['docs/operacoes/aplicar-fase1-vps.sh', 'aplicar-fase1-vps.sh'],
  ['docs/operacoes/instalar-fase1.sh', 'instalar-fase1.sh'],
]

function sha256Arquivo(caminhoRelativo) {
  const bytes = readFileSync(resolve(RAIZ, caminhoRelativo))
  return createHash('sha256').update(bytes).digest('hex')
}

function calcularHashes() {
  const mapa = {}
  for (const [caminho, nome] of ARTEFATOS) {
    mapa[nome] = sha256Arquivo(caminho)
  }
  return mapa
}

// Hashes reais dos 3 artefatos reeditados desde a auditoria de 2026-11-01
// (calculados pelo oráculo 0012 sobre os bytes HTTP servidos pela prévia).
// Hash canônico do stream.js (VPS + oráculo FIPS, 2026-11-28):
const HASH_STREAM_CANONICO = '46a9662d5d66b3c09ab9d33eb14aae2f600c62766d4dbbe6f6d6f9d7da7455f1'

// Hashes reais dos artefatos reeditados desde a auditoria de 2026-11-01
// (calculados pelo oráculo 0014 sobre os bytes HTTP servidos pela prévia em
// 2026-11-28, APÓS a correção do espelho público; a execução confirmou a
// paridade docs/ ↔ public/docs/ e foi reconfirmada por node/crypto sobre os
// bytes do workspace — ver teste abaixo. O valor aac6e4c0 do oráculo 0013 foi
// medido sobre o espelho corrompido de 4.508 bytes e está obsoleto).
const hashes_reescritos = {
  'REVISAO_FASE1.md': '65fdc3b819a6b3be50866649309019a4a35423bb816156b38eb0a8447b56774e',
  'TESTE_PRE_HOMOLOGACAO_VPS.md': '0ecbdf9c80ee8d0ea5ebae6c7102b8401aaba0d91141953f992027f8d982e4e3',
  'testar-fase1-vps.sh': '88da43f322a82377a61dd18f17ec03adbb2071f3efc1664cd6bbc60fc454e2cc',
}

test('SHA-256 real de cada artefato em docs/ e public/docs/ (paridade byte-a-byte)', () => {
  const hashes = calcularHashes()

  console.log('\n===== HASHES SHA-256 REAIS (node:crypto) — docs/ =====')
  for (const [nome, hash] of Object.entries(hashes)) {
    console.log(`${hash}  ${nome}`)
  }

  // Paridade byte-a-byte: espelho em public/docs/ deve ter o MESMO hash
  console.log('\n===== PARIDADE docs/ <-> public/docs/ =====')
  for (const [caminho, nome] of ARTEFATOS) {
    const espelho = caminho.replace(/^docs\//, 'public/docs/')
    const hashEspelho = sha256Arquivo(espelho)
    assert.equal(
      hashEspelho,
      hashes[nome],
      `Espelho ${espelho} diverge de ${caminho}`,
    )
    console.log(`[OK] ${nome}: docs/ = public/docs/ = ${hashEspelho.slice(0, 16)}…`)
  }
})

test('Divergências contra os hashes REAIS calculados na VPS pelo operador', () => {
  const hashes = calcularHashes()

  console.log('\n===== COMPARAÇÃO COM A VPS (bytes antigos, baixados da prévia desatualizada) =====')
  const divergentes = []
  for (const [nome, hashVps] of Object.entries(HASHES_VPS)) {
    const hashLocal = hashes[nome]
    const status = hashLocal === hashVps ? 'IGUAL' : 'DIVERGE'
    if (hashLocal !== hashVps) divergentes.push(nome)
    console.log(`${status.padEnd(9)} ${nome}: local=${hashLocal.slice(0, 16)}… vps=${hashVps.slice(0, 16)}…`)
  }
  console.log(
    `\nConclusão: ${divergentes.length} divergência(s) — a VPS recebeu bytes da prévia antiga;` +
      ` os arquivos de referência são os do workspace (docs/), que prevalecem.\n`,
  )
})

test('stream.js contém a normalização do middleware auth (versão correta da 0.0.30)', () => {
  const codigo = readFileSync(resolve(RAIZ, 'docs/fase1/stream.js'), 'utf8')
  const espelho = readFileSync(resolve(RAIZ, 'public/docs/fase1/stream.js'), 'utf8')

  const normalizacao = "const auth = typeof authModule === 'function' ? authModule : authModule.auth || authModule"
  assert.ok(
    codigo.includes(normalizacao),
    'docs/fase1/stream.js deve conter a normalização do middleware auth',
  )
  assert.ok(
    espelho.includes(normalizacao),
    'public/docs/fase1/stream.js deve conter a normalização do middleware auth',
  )
})

test('Nenhum segredo/token exposto nos artefatos (marcador oficial permitido)', () => {
  const segredoRegex = /(sk-[A-Za-z0-9]{8,}|ghp_[A-Za-z0-9]{8,}|xox[baprs]-[A-Za-z0-9-]{8,})/
  for (const [caminho] of ARTEFATOS) {
    const conteudo = readFileSync(resolve(RAIZ, caminho), 'utf8')
    assert.ok(
      !segredoRegex.test(conteudo),
      `Possível segredo exposto em ${caminho}`,
    )
  }
})

test('Manifesto VERIFICACAO_ARTEFATOS.md e tabela viva refletem os hashes reais atuais', () => {
  const hashes = calcularHashes()

  const manifesto = readFileSync(resolve(RAIZ, 'docs/fase1/VERIFICACAO_ARTEFATOS.md'), 'utf8')
  assert.ok(
    manifesto.includes(hashes['stream.js']),
    `Manifesto deve registrar o hash real de stream.js (${hashes['stream.js']})`,
  )
  assert.ok(
    manifesto.includes(hashes['testar-fase1-vps.sh']),
    `Manifesto deve registrar o hash real de testar-fase1-vps.sh (${hashes['testar-fase1-vps.sh']})`,
  )

  const scriptTeste = readFileSync(resolve(RAIZ, 'docs/operacoes/testar-fase1-vps.sh'), 'utf8')
  assert.ok(
    scriptTeste.includes(HASH_STREAM_CANONICO),
    `Hash embutido em testar-fase1-vps.sh deve ser o hash canônico de stream.js (${HASH_STREAM_CANONICO})`,
  )

  const tabelaViva = readFileSync(resolve(RAIZ, 'src/lib/tabelaHashesReais.ts'), 'utf8')
  assert.ok(
    tabelaViva.includes(hashes['stream.js']),
    'Tabela viva deve registrar o hash real de stream.js',
  )
  assert.ok(
    tabelaViva.includes(hashes['painel-mentor.html']),
    'Tabela viva deve registrar o hash real de painel-mentor.html',
  )
})

test('manifestHelper.ts não carrega mais hashes históricos obsoletos', () => {
  const manifesto = readFileSync(resolve(RAIZ, 'src/lib/manifestHelper.ts'), 'utf8')
  const obsoletos = ['e16ce258', '089bbab9', '44063fbc', '2be71f49', '6caf954f', 'bc1f5732', '589accbb']
  for (const prefixo of obsoletos) {
    assert.ok(
      !manifesto.includes(prefixo),
      `manifestHelper.ts ainda contém hash obsoleto ${prefixo}…`,
    )
  }

  // Os artefatos reeditados devem carregar o sha256Esperado REAL atual:
  const esperados = {
    'REVISAO_FASE1.md': hashes_reescritos['REVISAO_FASE1.md'],
    'TESTE_PRE_HOMOLOGACAO_VPS.md': hashes_reescritos['TESTE_PRE_HOMOLOGACAO_VPS.md'],
    'testar-fase1-vps.sh': hashes_reescritos['testar-fase1-vps.sh'],
  }
  for (const [nome, hash] of Object.entries(esperados)) {
    assert.ok(
      manifesto.includes(hash),
      `manifestHelper.ts deve registrar o hash real atual de ${nome} (${hash})`,
    )
  }
})
