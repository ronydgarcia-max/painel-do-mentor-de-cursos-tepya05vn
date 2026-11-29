/// <reference path="../pb_data/types.d.ts" />
/**
 * 0018_oraculo_restauracao_fonte_externa.js — ORÁCULO 0017/0018 (restauração do painel)
 *
 * Contexto: o painel-mentor.html REGREDIU no workspace (mock antigo b9c3c701) e o
 * conteúdo canônico é 2c212e57f1c07fd80f5e988b56b08be539a763670d17bdfc199a32ba15cc8241
 * (63.830 bytes), medido sobre os bytes HTTP servidos pela prévia (oráculos
 * 0013/0014/0015/0016). A regra permanente: o html NUNCA é regenerado — só
 * restauração byte-exata a partir de uma fonte que comprove o hash.
 *
 * Este oráculo mede as FONTES EXTERNAS CANDIDATAS (GitHub raw, branches/caminhos
 * em ordem de tentativa) e grava em oraculo_fase1 o status HTTP, o SHA-256 e o
 * tamanho de cada uma, mais a flag _BATE (1 se SHA-256 = 2c212e57...8241 e
 * tamanho = 63830 bytes):
 *
 *  0017_FONTE_NOVO_PAINEL_*   (branch main, caminho NOVO_PAINEL)
 *  0017_FONTE_ANTIGO_*        (branch main, caminho antigo docs/fase1/)
 *  0017_FONTE_CORRECAO_NOVO_* (branch correcao-fluxo-cursos, caminho NOVO_PAINEL)
 *  0017_FONTE_CORRECAO_*      (branch correcao-fluxo-cursos, caminho antigo)
 *
 * Nenhum hash é inventado: tudo vem dos bytes HTTP da fonte medida. Falha de
 * calibração FIPS ou erro de rede bloqueia o apply; divergência de hash da fonte
 * é REGISTRADA (_BATE=0) e não bloqueia, para o registro ficar auditável.
 *
 * UPSERT por chave: re-execução atualiza o valor medido, nunca duplica.
 * Idempotência: no-op em banco vazio (sem oraculo_fase1, nada gravado).
 *
 * NOTA: o número ordinal 0017 foi registrado no backend com o conteúdo inicial
 * deste oráculo (2 primeiras fontes) — esta 0018 usa as CHAVES com prefixo 0017_
 * para manter a série única e auditável, e o ordinal 0018 apenas incrementa.
 */
migrate(
  (app) => {
    // Calibração FIPS 180-4 (mesma dos oráculos 0011/0012/0013/0014/0015/0016)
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

    const HASH_PAINEL = '2c212e57f1c07fd80f5e988b56b08be539a763670d17bdfc199a32ba15cc8241'
    const TAMANHO_PAINEL = 63830

    const fontes = [
      {
        prefixo: '0017_FONTE_NOVO_PAINEL',
        url: 'https://raw.githubusercontent.com/ronydgarcia-max/painel-do-mentor-de-cursos-tepya05vn/main/docs/fase1/NOVO_PAINEL/painel-mentor.html',
      },
      {
        prefixo: '0017_FONTE_ANTIGO',
        url: 'https://raw.githubusercontent.com/ronydgarcia-max/painel-do-mentor-de-cursos-tepya05vn/main/docs/fase1/painel-mentor.html',
      },
      {
        prefixo: '0017_FONTE_CORRECAO_NOVO',
        url: 'https://raw.githubusercontent.com/ronydgarcia-max/painel-do-mentor-de-cursos-tepya05vn/correcao-fluxo-cursos/docs/fase1/NOVO_PAINEL/painel-mentor.html',
      },
      {
        prefixo: '0017_FONTE_CORRECAO',
        url: 'https://raw.githubusercontent.com/ronydgarcia-max/painel-do-mentor-de-cursos-tepya05vn/correcao-fluxo-cursos/docs/fase1/painel-mentor.html',
      },
    ]

    let col
    try {
      col = app.findCollectionByNameOrId('oraculo_fase1')
    } catch (_) {
      console.log('[0018_oraculo] oraculo_fase1 ausente — no-op (DB vazio).')
      return
    }

    // UPSERT por chave: re-execução atualiza o valor medido (nada é inventado).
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
      console.log('[0018_oraculo] ' + chave + '=' + valor)
    }

    for (const fonte of fontes) {
      const resposta = $http.send({
        url: fonte.url,
        method: 'GET',
        headers: { accept: 'application/octet-stream' },
      })
      if (resposta.statusCode !== 200) {
        salvar(fonte.prefixo + '_HTTP_STATUS', String(resposta.statusCode))
        salvar(fonte.prefixo + '_BATE', '0')
        continue
      }
      const bytes = resposta.raw
      const hash = $security.sha256(bytes)
      const bate = hash === HASH_PAINEL && bytes.length === TAMANHO_PAINEL ? '1' : '0'
      salvar(fonte.prefixo + '_HTTP_STATUS', '200')
      salvar(fonte.prefixo + '_SHA256', hash)
      salvar(fonte.prefixo + '_TAMANHO', String(bytes.length))
      salvar(fonte.prefixo + '_BATE', bate)
    }
  },
  (app) => {},
)
