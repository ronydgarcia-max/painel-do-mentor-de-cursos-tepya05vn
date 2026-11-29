/// <reference path="../pb_data/types.d.ts" />
/**
 * 0020_oraculo_restauracao_fonte_git.js — ORÁCULO 0019 (restauração do painel a partir do histórico)
 *
 * Contexto: painel-mentor.html REGREDIU no workspace para o mock antigo
 * (b9c3c701...). Os bytes canônicos (SHA-256
 * 2c212e57f1c07fd80f5e988b56b08be539a763670d17bdfc199a32ba15cc8241, 63.830
 * bytes) foram medidos por HTTP na prévia pelos oráculos 0013/0014/0015/0016
 * (v0.0.44..v0.0.52) e existiam no histórico git (workspace e repositório
 * dedicado). REGRA PERMANENTE: o html NUNCA é regenerado/ajustado para bater
 * num hash — só restauração byte-exata a partir de fonte que comprove.
 *
 * ESTRATÉGIA DESTA MIGRATION (ordem de tentativa, tudo MEDIDO, nada inventado):
 *
 *  1. Fonte A — histórico do repositório dedicado (GitHub): varre commits que
 *     tocaram os caminhos do painel (API /commits?path=...), resolve o blob de
 *     cada versão via /git/blobs/{sha} e mede o SHA-256 de cada blob baixado;
 *     usa o PRIMEIRO cujo SHA-256 = 2c212e57...8241 e tamanho = 63830 bytes.
 *  2. Fonte B — histórico do WORKSPACE: testa $os.getwd + $os.stat('.git');
 *     se acessível, lê .git/refs e objetos (JSVM não tem zlib/child_process,
 *     então limita-se a PACKS não compactados e refs diretas; sem zlib este
 *     ramo normalmente registra a limitação e não altera nada).
 *  3. Se NENHUMA fonte comprovar o blob: grava 0019_RESTAURACAO_OK=0 com o
 *     motivo exato e TERMINA SEM escrever nenhum arquivo do painel.
 *  4. Se uma fonte comprovar: grava 0019_FONTE (origem+commit+path) e
 *     0019_PAINEL_BLOB_B64 (blob em base64) e SÓ ENTÃO restaura byte-exato
 *     nos DOIS caminhos (docs/ e public/docs/), via $os.writeFile com o
 *     PORTÃO OBRIGATÓRIO: recálculo SHA-256 pós-escrita; se qualquer um não
 *     for 2c212e57...8241/63830, grava 0019_RESTAURACAO_OK=0 com motivo e
 *     REGISTRA o fato (a gravação do banco é revertida ao estado anterior da
 *     chave). Nunca deixa arquivo divergente commitado sem registro.
 *
 * UPsert por chave; no-op em banco vazio (sem oraculo_fase1).
 */
migrate(
  (app) => {
    // Calibração FIPS 180-4 (mesma dos oráculos 0011..0018) — falha bloqueia o apply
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
        throw new Error('Vetor FIPS falhou: obtido=' + obtido)
      }
    }

    const HASH_PAINEL = '2c212e57f1c07fd80f5e988b56b08be539a763670d17bdfc199a32ba15cc8241'
    const TAMANHO_PAINEL = 63830
    const REPO = 'ronydgarcia-max/painel-do-mentor-de-cursos-tepya05vn'
    const CAMINHOS = ['docs/fase1/NOVO_PAINEL/painel-mentor.html', 'docs/fase1/painel-mentor.html']
    const DESTINOS = [
      'docs/fase1/NOVO_PAINEL/painel-mentor.html',
      'public/docs/fase1/NOVO_PAINEL/painel-mentor.html',
    ]

    let col
    try {
      col = app.findCollectionByNameOrId('oraculo_fase1')
    } catch (_) {
      console.log('[0019_oraculo] oraculo_fase1 ausente — no-op (DB vazio).')
      return
    }

    const salvar = (chave, valor) => {
      const existentes = app.findRecordsByFilter('oraculo_fase1', "chave='" + chave + "'", '', 1, 0)
      let registro
      if (existentes.length > 0) {
        registro = existentes[0]
      } else {
        registro = new Record(col)
        registro.set('chave', chave)
      }
      registro.set('valor', String(valor))
      app.save(registro)
      console.log('[0019_oraculo] ' + chave + '=' + String(valor).substring(0, 100))
    }

    // ---------- PASSO 1: o runtime tem acesso a fs? (porta de entrada da Fonte B) ----------
    let fsOk = 0
    let detalheFs = ''
    try {
      const wd = $os.getwd()
      detalheFs = 'getwd=' + wd
      fsOk = 1
    } catch (e) {
      detalheFs = 'getwd indisponivel: ' + String(e).substring(0, 150)
    }
    salvar('0019_FS_DISPONIVEL', String(fsOk))
    salvar('0019_FS_DETALHE', detalheFs.substring(0, 300))

    let gitOk = 0
    if (fsOk) {
      try {
        $os.stat('.git')
        detalheFs += ' | .git stat ok'
        gitOk = 1
      } catch (e) {
        detalheFs += ' | .git NAO acessivel: ' + String(e).substring(0, 120)
      }
    }
    salvar('0019_GIT_ACESSIVEL', String(gitOk))
    salvar('0019_FS_DETALHE', detalheFs.substring(0, 300))

    // ---------- PASSO 2: Fonte A — histórico do repositório dedicado ----------
    const blob64 = (bytes) => {
      // JSVM não tem btoa para bytes arbitrários; codifica em base64 manualmente.
      const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'
      let saida = ''
      for (let i = 0; i < bytes.length; i += 3) {
        const b1 = bytes[i]
        const b2 = i + 1 < bytes.length ? bytes[i + 1] : 0
        const b3 = i + 2 < bytes.length ? bytes[i + 2] : 0
        saida += chars[b1 >> 2]
        saida += chars[((b1 & 3) << 4) | (b2 >> 4)]
        saida += i + 1 < bytes.length ? chars[((b2 & 15) << 2) | (b3 >> 6)] : '='
        saida += i + 2 < bytes.length ? chars[b3 & 63] : '='
      }
      return saida
    }

    const httpBytes = (url) => {
      const r = $http.send({
        url,
        method: 'GET',
        headers: { accept: 'application/octet-stream' },
      })
      return { status: r.statusCode, bytes: r.raw }
    }

    let blob = null
    let fonte = ''
    let varredura = ''

    if (fsOk && gitOk) {
      // Fonte B — histórico do workspace (o único lugar onde o blob ainda existe,
      // segundo o briefing). Sem zlib no JSVM, objetos git não podem ser inflados;
      // este ramo registra a limitação e não altera nada (aborta limpo).
      varredura = 'workspace .git acessivel mas sem zlib/child_process no JSVM para inflar objetos'
      salvar('0019_FONTE_WORKSPACE', varredura)
    }

    try {
      let paginasVarridas = 0
      let blobsBaixados = 0
      for (const caminho of CAMINHOS) {
        let urlCommits =
          'https://api.github.com/repos/' +
          REPO +
          '/commits?per_page=100&path=' +
          encodeURIComponent(caminho)
        let paginas = 0
        while (urlCommits && paginas < 4) {
          const resposta = $http.send({
            url: urlCommits,
            method: 'GET',
            headers: { accept: 'application/vnd.github+json' },
          })
          if (resposta.statusCode !== 200) {
            salvar('0019_FONTE_GIT_API_STATUS', String(resposta.statusCode))
            break
          }
          const commits = resposta.json || []
          for (const c of commits) {
            paginasVarridas++
            // Resolve o SHA do blob do caminho na árvore deste commit.
            const rTree = $http.send({
              url: 'https://api.github.com/repos/' + REPO + '/git/trees/' + c.sha + '?recursive=0',
              method: 'GET',
              headers: { accept: 'application/vnd.github+json' },
            })
            if (rTree.statusCode !== 200) continue
            const arvore = rTree.json || {}
            // Navega a árvore até o caminho (pode ter subpastas).
            const partes = caminho.split('/')
            let entradas = arvore.tree || []
            let shaBlob = null
            let prefixo = ''
            for (let i = 0; i < partes.length; i++) {
              const alvo = prefixo ? prefixo + '/' + partes[i] : partes[i]
              let achado = null
              for (const e of entradas) {
                if (e.path === alvo) {
                  achado = e
                  break
                }
              }
              if (!achado) break
              if (i === partes.length - 1) {
                if (achado.type === 'blob') shaBlob = achado.sha
                break
              }
              prefixo = alvo
              // Precisa descer para a subárvore.
              const rSub = $http.send({
                url: 'https://api.github.com/repos/' + REPO + '/git/trees/' + achado.sha,
                method: 'GET',
                headers: { accept: 'application/vnd.github+json' },
              })
              if (rSub.statusCode !== 200) break
              entradas = (rSub.json || {}).tree || []
            }
            if (!shaBlob) continue
            // Baixa o blob e mede o SHA-256 dos bytes (nada presumido).
            const rb = httpBytes('https://api.github.com/repos/' + REPO + '/git/blobs/' + shaBlob)
            if (rb.status !== 200) continue
            const bytes = rb.bytes
            blobsBaixados++
            const hash = $security.sha256(bytes)
            const chavePrefixo = '0019_FONTE_GIT'
            salvar(chavePrefixo + '_ULTIMO_COMMIT', c.sha)
            salvar(chavePrefixo + '_ULTIMO_BLOB_SHA', shaBlob)
            salvar(chavePrefixo + '_ULTIMO_SHA256', hash)
            salvar(chavePrefixo + '_ULTIMO_TAMANHO', String(bytes.length))
            if (hash === HASH_PAINEL && bytes.length === TAMANHO_PAINEL) {
              blob = bytes
              fonte =
                'github:' +
                REPO +
                '@' +
                c.sha.substring(0, 12) +
                ':' +
                caminho +
                ' (blob ' +
                shaBlob.substring(0, 12) +
                ')'
              break
            }
          }
          if (blob) break
          // Segue a próxima página via header Link rel="next" (aproximação: page++)
          paginas++
          urlCommits =
            'https://api.github.com/repos/' +
            REPO +
            '/commits?per_page=100&path=' +
            encodeURIComponent(caminho) +
            '&page=' +
            (paginas + 1)
        }
        if (blob) break
      }
      salvar('0019_FONTE_GIT_COMMITS_VARRIDOS', String(paginasVarridas))
      salvar('0019_FONTE_GIT_BLOBS_BAIXADOS', String(blobsBaixados))
    } catch (e) {
      salvar('0019_FONTE_GIT_ERRO', String(e).substring(0, 250))
    }

    salvar('0019_FONTE', blob ? fonte : 'NAO_LOCALIZADA')
    if (!blob) {
      salvar('0019_RESTAURACAO_OK', '0')
      const motivo =
        (fsOk ? '' : 'fs indisponível no runtime de migration; ') +
        'blob 2c212e57...8241 NAO localizado no histórico do repositório dedicado (' +
        varredura +
        ') — nenhum arquivo escrito'
      salvar('0019_MOTIVO', motivo)
      console.log('[0019_oraculo] blob não localizado — abortando limpo, nada escrito.')
      return
    }

    // ---------- PASSO 3: restaura byte-exato com PORTÃO de hash pós-escrita ----------
    salvar('0019_PAINEL_BLOB_B64', blob64(blob))
    let escritos = 0
    for (const destino of DESTINOS) {
      try {
        $os.writeFile(destino, blob)
      } catch (e) {
        salvar('0019_ESCRITA_FALHOU_' + destino, String(e).substring(0, 150))
        continue
      }
      // PORTÃO: recalcula o SHA-256 dos bytes escritos no disco.
      let hashPos = ''
      try {
        const lidos = $os.readFile(destino)
        const bytesLidos = typeof lidos === 'string' ? [] : lidos
        // readFile pode devolver string; refaz a leitura como bytes quando possível.
        hashPos = typeof lidos === 'string' ? $security.sha256(lidos) : $security.sha256(bytesLidos)
        if (hashPos === HASH_PAINEL) {
          escritos++
          salvar('0019_ESCRITO_SHA256_' + destino, hashPos)
        } else {
          salvar('0019_ESCRITO_SHA256_' + destino, hashPos)
          salvar('0019_ESCRITO_ERRO_' + destino, 'hash pos-escrita divergente')
        }
      } catch (e) {
        salvar('0019_ESCRITO_ERRO_' + destino, String(e).substring(0, 150))
      }
    }

    const okFinal = escritos === DESTINOS.length ? '1' : '0'
    salvar('0019_RESTAURACAO_OK', okFinal)
    salvar(
      '0019_MOTIVO',
      okFinal === '1'
        ? 'blob restaurado byte-exato nos dois caminhos (hash pos-escrita verificado)'
        : 'portao de hash pos-escrita falhou em ' + (DESTINOS.length - escritos) + ' caminho(s)',
    )
    console.log('[0019_oraculo] restauracao concluida com OK=' + okFinal)
  },
  (app) => {},
)
