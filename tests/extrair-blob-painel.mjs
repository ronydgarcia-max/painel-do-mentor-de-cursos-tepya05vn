/**
 * Extração byte-exata de docs/fase1/NOVO_PAINEL/painel-mentor.html do histórico
 * git do workspace (.git/objects soltos, sem packfiles).
 *
 * Estratégia:
 *  1. LER APENAS — navega refs -> commits -> árvores (readFileSync binário, sem
 *     escrever nada no html).
 *  2. Para cada blob candidato, computa SHA-256 do conteúdo CRU (node:crypto,
 *     sem adicionar/trim nada) e compara com o canônico 2c212e57...8241.
 *  3. SOMENTE se o hash bater: escreve os bytes exatos nos dois caminhos
 *     (docs/ e public/docs/) e re-verifica o hash do arquivo escrito.
 *
 * Hash alvo: 2c212e57f1c07fd80f5e988b56b08be539a763670d17bdfc199a32ba15cc8241
 * Tamanho:   63830 bytes
 *
 * Modos: node tests/extrair-blob-painel.mjs (restaura) | --scan (só inventaria)
 */
import { readFileSync, writeFileSync, readdirSync } from 'node:fs'
import { mkdirSync } from 'node:fs'
import { inflateSync } from 'node:zlib'
import { createHash } from 'node:crypto'
import { resolve, dirname } from 'node:path'

const RAIZ = resolve(import.meta.dirname, '..')
const GIT = resolve(RAIZ, '.git')
const HASH_ALVO = '2c212e57f1c07fd80f5e988b56b08be539a763670d17bdfc199a32ba15cc8241'
const TAMANHO_ALVO = 63830
const SO_SCAN = process.argv.includes('--scan')

const sha256Hex = (buf) => createHash('sha256').update(buf).digest('hex')

// ---------- leitura de objetos soltos (.git/objects/xx/yyyy...) ----------
const lerObjeto = (oid) => {
  const caminho = resolve(GIT, 'objects', oid.slice(0, 2), oid.slice(2))
  const comprimido = readFileSync(caminho)
  const bruto = inflateSync(comprimido)
  const nulo = bruto.indexOf(0x00)
  if (nulo === -1) throw new Error(`objeto ${oid} malformado (sem \\0)`)
  const cabecalho = bruto.subarray(0, nulo).toString('utf8')
  const [tipo, tamanhoStr] = cabecalho.split(' ')
  const dados = bruto.subarray(nulo + 1)
  if (Number(tamanhoStr) !== dados.length) {
    throw new Error(`objeto ${oid}: tamanho no cabeçalho ${tamanhoStr} != ${dados.length}`)
  }
  return { tipo, dados }
}

const oidDe = (linha) => {
  // linha: "100644 blob <oid>\t<caminho>" ou "040000 tree <oid>\t<dir>"
  const partes = linha.split('\t')
  const meta = partes[0].split(' ')
  return { modo: meta[0], tipo: meta[1], oid: meta[2], nome: partes.slice(1).join('\t') }
}

const lerArvore = (oid) =>
  lerObjeto(oid)
    .dados.toString('utf8')
    .split('\n')
    .filter(Boolean)
    .map(oidDe)

const lerCommit = (oid) => {
  const texto = lerObjeto(oid).dados.toString('utf8')
  const tree = /^tree ([0-9a-f]{40})$/m.exec(texto)?.[1]
  const parent = [...texto.matchAll(/^parent ([0-9a-f]{40})$/gm)].map((m) => m[1])
  const msg = texto.split('\n\n').slice(1).join('\n\n').split('\n')[0]
  return { tree, parent, msg }
}

// Percorre caminho relativo dentro de árvores aninhadas; retorna oid do blob.
const resolverCaminho = (treeOid, partes) => {
  let atual = treeOid
  for (let i = 0; i < partes.length; i++) {
    const entradas = lerArvore(atual)
    const achou = entradas.find((e) => e.nome === partes[i])
    if (!achou) return null
    atual = achou.oid
  }
  return atual
}

// ---------- coleta de commits candidatos ----------
const refs = []
const adicionarRef = (nome, oid) => refs.push({ nome, oid })
const raizTags = resolve(GIT, 'refs/tags')
try {
  for (const n of readdirSync(raizTags)) {
    adicionarRef('tags/' + n, readFileSync(resolve(raizTags, n), 'utf8').trim())
  }
} catch (_) {}
const raizHeads = resolve(GIT, 'refs/heads')
try {
  for (const n of readdirSync(raizHeads)) {
    adicionarRef('heads/' + n, readFileSync(resolve(raizHeads, n), 'utf8').trim())
  }
} catch (_) {}

try {
  const packed = readFileSync(resolve(GIT, 'packed-refs'), 'utf8')
  for (const linha of packed.split('\n')) {
    if (!linha || linha.startsWith('#')) continue
    const [oid, nome] = linha.split(' ')
    // refs soltas prevalecem sobre packed
    if (!refs.some((r) => r.nome === nome.replace(/^refs\//, ''))) {
      adicionarRef(nome.replace(/^refs\//, ''), oid)
    }
  }
} catch (_) {}

const ORIG_HEAD = (() => {
  try {
    return readFileSync(resolve(GIT, 'ORIG_HEAD'), 'utf8').trim()
  } catch (_) {
    return null
  }
})()
if (ORIG_HEAD) adicionarRef('ORIG_HEAD', ORIG_HEAD)

// ---------- varredura por BFS na DAG de commits ----------
const CAMINHOS = [
  ['docs', 'fase1', 'NOVO_PAINEL', 'painel-mentor.html'],
  ['docs', 'fase1', 'painel-mentor.html'],
]
const visitados = new Set()
const fila = [...refs]
const candidatos = [] // { ref, oid, msg, blobOid, hash, tamanho }

while (fila.length > 0) {
  const { oid, nome } = fila.shift()
  if (!oid || visitados.has(oid)) continue
  visitados.add(oid)
  let commit
  try {
    commit = lerCommit(oid)
  } catch (_) {
    continue // ref pode apontar para tag anotada ou objeto ausente
  }
  if (!commit.tree) continue
  for (const partes of CAMINHOS) {
    const blobOid = resolverCaminho(commit.tree, partes)
    if (!blobOid) continue
    const { tipo, dados } = lerObjeto(blobOid)
    if (tipo !== 'blob') continue
    const hash = sha256Hex(dados)
    candidatos.push({
      ref: nome,
      commit: oid,
      msg: commit.msg,
      caminho: partes.join('/'),
      blobOid,
      hash,
      tamanho: dados.length,
    })
  }
  for (const pai of commit.parent) fila.push({ oid: pai, nome })
}

console.log(`\n===== CANDIDATOS (painel-mentor.html em ${CAMINHOS.map((c) => c.join('/')).join(' ou ')}) =====`)
for (const c of candidatos) {
  const bate = c.hash === HASH_ALVO && c.tamanho === TAMANHO_ALVO ? 'CANONICO' : 'nao-canonico'
  console.log(
    `[${bate}] ref=${c.ref} commit=${c.commit.slice(0, 12)} msg="${c.msg.slice(0, 60)}" ` +
      `caminho=${c.caminho} blob=${c.blobOid} tamanho=${c.tamanho} sha256=${c.hash}`,
  )
}
console.log(`Total: ${candidatos.length} candidatos\n`)

const canonicos = candidatos.filter((c) => c.hash === HASH_ALVO && c.tamanho === TAMANHO_ALVO)
if (SO_SCAN) {
  console.log('[scan] Só varredura — nada escrito.')
  process.exit(0)
}

if (canonicos.length === 0) {
  console.error('NENHUM blob com o hash canônico no histórico. NADA FOI ESCRITO.')
  process.exit(1)
}

// ---------- restauração byte-exata ----------
const blob = lerObjeto(canonicos[0].blobOid).dados
const alvos = [
  ['docs', 'fase1', 'NOVO_PAINEL', 'painel-mentor.html'],
  ['public', 'docs', 'fase1', 'NOVO_PAINEL', 'painel-mentor.html'],
]
for (const partes of alvos) {
  const caminho = resolve(RAIZ, ...partes)
  mkdirSync(dirname(caminho), { recursive: true })
  writeFileSync(caminho, blob)
  const hashEscrito = sha256Hex(readFileSync(caminho))
  const tamanhoEscrito = readFileSync(caminho).length
  console.log(`[escrito] ${partes.join('/')} — sha256=${hashEscrito} tamanho=${tamanhoEscrito}`)
  if (hashEscrito !== HASH_ALVO || tamanhoEscrito !== TAMANHO_ALVO) {
    console.error('ERRO: bytes escritos não batem com o alvo. ABORTANDO.')
    process.exit(1)
  }
}
console.log(`\nOK — restauração byte-exata concluída (fonte: commit ${canonicos[0].commit}).`)
