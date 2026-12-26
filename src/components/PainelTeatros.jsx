// src/components/PainelTeatros.jsx
// Aba "Teatros" do /admin: cadastrar, editar e ver os nomes citados em
// musicais que ainda não têm teatro cadastrado. Não há botão de excluir.

import { useEffect, useMemo, useRef, useState } from "react"
import { Link } from "react-router-dom"
import { lerIndiceHome } from "../indiceHome"
import { teatros, encontrarTeatroPorNome } from "../data/teatros"
import { acharConflito, carregarTeatros, chaveNome, salvarTeatro, semAcento, useTeatros } from "../teatrosBanco"

const UFS = ["AC", "AL", "AM", "AP", "BA", "CE", "DF", "ES", "GO", "MA", "MG", "MS", "MT", "PA", "PB", "PE", "PI", "PR", "RJ", "RN", "RO", "RR", "RS", "SC", "SE", "SP", "TO"]
const FORA = "fora"

// Nomes sem informação suficiente para cadastrar: não aparecem como pendentes.
const IGNORAR = ["Circo Arco-Iris - São Paulo", "Teatro de Arena RJ"].map(chaveNome)

const VAZIO = { nomeOficial: "", aliases: "", endereco: "", bairro: "", cidade: "", uf: "SP", pais: "", salas: "", palcoVariavel: false, guardarNome: true }

const linhas = (texto) => {
  const vistos = new Set()
  return (texto || "").split("\n").map((l) => l.trim()).filter((l) => {
    if (!l || vistos.has(chaveNome(l))) return false
    vistos.add(chaveNome(l))
    return true
  })
}

const nomesDoMusical = (m) =>
  (m.teatros && m.teatros.length > 0 ? m.teatros.flatMap((i) => i.teatros || []) : [m.teatro])
    .map((n) => (n || "").trim())
    .filter(Boolean)

// Quantos itens cada lista mostra antes do "Mostrar todos"
const LIMITE = 10

// Para sugerir "é o mesmo que": ignora acento, "Theatro" e pontuação.
const paraComparar = (s) => semAcento(s).replace(/\btheatro\b/g, "teatro").replace(/[^a-z0-9]+/g, " ").trim()

function parecidos(nome) {
  const alvo = paraComparar(nome)
  const nota = (t) => Math.max(...[t.nomeOficial, ...t.aliases].map((n) => {
    const c = paraComparar(n)
    if (c === alvo) return 2
    return Math.min(c.length, alvo.length) >= 10 && (c.includes(alvo) || alvo.includes(c)) ? 1 : 0
  }))
  return teatros.map((t) => ({ t, n: nota(t) })).filter((x) => x.n > 0).sort((a, b) => b.n - a.n).slice(0, 2).map((x) => x.t)
}

function paraFormulario(t) {
  const partes = (t.cidade || "").split(" - ")
  const fim = partes.length > 1 ? partes.pop().trim() : ""
  const brasil = UFS.includes(fim)
  return {
    nomeOficial: t.nomeOficial,
    aliases: t.aliases.join("\n"),
    endereco: t.endereco || "",
    bairro: t.bairro || "",
    cidade: partes.join(" - ").trim(),
    uf: brasil ? fim : FORA,
    pais: brasil ? "" : fim,
    salas: (t.salas || []).join("\n"),
    palcoVariavel: t.palcoVariavel === true,
    guardarNome: true,
  }
}

const estiloCampo = { width: "100%", boxSizing: "border-box", padding: "10px 12px", border: "1px solid #e8e8e4", borderRadius: "8px", fontFamily: "var(--fonte-corpo)", fontSize: "15px", outline: "none", background: "#fff" }
const estiloCaixa = { background: "#fff", border: "1px solid #e8e8e4", borderRadius: "12px", padding: "20px", marginBottom: "24px" }
const estiloTitulo = { fontFamily: "var(--fonte-titulo)", fontSize: "20px", margin: "0 0 12px" }
const estiloBotaoLeve = { background: "transparent", color: "#555", border: "1px solid #ccc", borderRadius: "6px", padding: "8px 14px", fontFamily: "var(--fonte-corpo)", fontSize: "14px", cursor: "pointer" }

function Campo({ rotulo, ajuda, children }) {
  return (
    <label style={{ display: "block", marginBottom: "14px" }}>
      <span style={{ display: "block", fontSize: "14px", fontWeight: "600", color: "#444", marginBottom: "4px" }}>{rotulo}</span>
      {children}
      {ajuda && <span style={{ display: "block", fontSize: "13px", color: "#888", marginTop: "4px", lineHeight: 1.4 }}>{ajuda}</span>}
    </label>
  )
}

export default function PainelTeatros({ usuario, atualizarIndice }) {
  const { versao, carregado } = useTeatros()
  const [indice, setIndice] = useState(null)
  const [indiceFalhou, setIndiceFalhou] = useState(false)
  const [form, setForm] = useState(null)          // null = formulário fechado
  const [editando, setEditando] = useState(null)  // teatro em edição, como estava ao abrir
  const [salvando, setSalvando] = useState(false)
  const [erro, setErro] = useState("")
  const [salvo, setSalvo] = useState(null)        // { id, nome }
  const [statusIndice, setStatusIndice] = useState("")
  const [busca, setBusca] = useState("")
  const [todosCadastrados, setTodosCadastrados] = useState(false)
  const [todosPendentes, setTodosPendentes] = useState(false)
  const topo = useRef(null)

  useEffect(() => {
    let ativo = true
    carregarTeatros(true)
    lerIndiceHome()
      .then((r) => { if (ativo) { if (r) setIndice(r.itens); else setIndiceFalhou(true) } })
      .catch(() => { if (ativo) setIndiceFalhou(true) })
    return () => { ativo = false }
  }, [])

  // nome citado (em minúsculas) -> { nome, titulos }
  const citados = useMemo(() => {
    const mapa = new Map()
    ;(indice || []).forEach((m) => {
      new Set(nomesDoMusical(m)).forEach((nome) => {
        const chave = chaveNome(nome)
        if (!mapa.has(chave)) mapa.set(chave, { nome, titulos: [] })
        mapa.get(chave).titulos.push(m.titulo)
      })
    })
    return mapa
  }, [indice])

  const pendentes = useMemo(
    () => [...citados.entries()]
      .filter(([chave, c]) => !IGNORAR.includes(chave) && !encontrarTeatroPorNome(c.nome))
      .map(([, c]) => ({ ...c, parecidos: parecidos(c.nome) }))
      .sort((a, b) => b.titulos.length - a.titulos.length || a.nome.localeCompare(b.nome, "pt-BR")),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [citados, versao]
  )

  const encontrados = useMemo(() => {
    const termo = semAcento(busca)
    return teatros
      .filter((t) => !termo || [t.nomeOficial, ...t.aliases, t.bairro, t.cidade].some((c) => semAcento(c).includes(termo)))
      .sort((a, b) => a.nomeOficial.localeCompare(b.nomeOficial, "pt-BR"))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [busca, versao])

  const mudar = (campo, valor) => setForm((f) => ({ ...f, [campo]: valor }))

  function abrir(novoForm, teatro) {
    if (form && !window.confirm("O formulário aberto será descartado. Continuar?")) return
    setForm(novoForm)
    setEditando(teatro || null)
    setErro("")
    setSalvo(null)
    setTimeout(() => topo.current?.scrollIntoView?.({ behavior: "smooth", block: "start" }), 0)
  }

  function editar(teatro, nomeExtra) {
    const f = paraFormulario(teatro)
    if (nomeExtra) f.aliases = [f.aliases, nomeExtra].filter(Boolean).join("\n")
    abrir(f, teatro)
  }

  const nomeMudou = !!editando && !!form && !!form.nomeOficial.trim() && chaveNome(form.nomeOficial) !== chaveNome(editando.nomeOficial)

  function montarDados() {
    const nomeOficial = form.nomeOficial.trim()
    const extra = nomeMudou && form.guardarNome ? `\n${editando.nomeOficial}` : ""
    return {
      nomeOficial,
      aliases: linhas(form.aliases + extra).filter((a) => chaveNome(a) !== chaveNome(nomeOficial)),
      endereco: form.endereco.trim(),
      bairro: form.bairro.trim(),
      cidade: `${form.cidade.trim()} - ${form.uf === FORA ? form.pais.trim() : form.uf}`,
      salas: linhas(form.salas),
      palcoVariavel: form.palcoVariavel,
    }
  }

  function validar(dados) {
    if (!dados.nomeOficial) return "Preencha o nome oficial."
    if (!form.cidade.trim()) return "Preencha a cidade."
    if (form.uf === FORA && !form.pais.trim()) return "Preencha o país."
    const comVirgula = [dados.nomeOficial, ...dados.aliases].find((n) => n.includes(","))
    if (comVirgula) return `Tire a vírgula de "${comVirgula}". No cadastro do musical, a vírgula separa um teatro do outro. Para outros nomes, use um por linha.`
    const conflito = acharConflito(dados, editando?.id)
    if (conflito) return `"${conflito.nome}" já pertence a ${conflito.teatro.nomeOficial} (${conflito.teatro.cidade}). Se são dois teatros diferentes, coloque a sigla do estado no nome, como em "Teatro João Caetano (SP)".`
    if (editando) {
      const agora = new Set([dados.nomeOficial, ...dados.aliases].map(chaveNome))
      const tirados = [editando.nomeOficial, ...editando.aliases].filter((n) => !agora.has(chaveNome(n)))
      if (tirados.length > 0 && !indice) return "Não dá para tirar um nome agora, porque a lista de musicais não carregou. Recarregue a página e tente de novo."
      const usado = tirados.find((n) => citados.has(chaveNome(n)))
      if (usado) {
        const n = citados.get(chaveNome(usado)).titulos.length
        return `"${usado}" está escrito em ${n} ${n === 1 ? "musical" : "musicais"}. Deixe esse nome em "Outros nomes" para não quebrar o link.`
      }
    }
    return ""
  }

  async function salvar() {
    const dados = montarDados()
    const problema = validar(dados)
    if (problema) { setErro(problema); return }
    setSalvando(true)
    setErro("")
    try {
      const id = await salvarTeatro(editando?.id || "", dados, usuario?.uid)
      setSalvo({ id, nome: dados.nomeOficial })
      setStatusIndice("")
      setForm(null)
      setEditando(null)
    } catch (e) {
      console.error("Erro ao salvar teatro:", e)
      setErro(e?.code ? "Não foi possível salvar. Confira a internet e tente de novo." : e.message)
    }
    setSalvando(false)
  }

  async function rodarIndice() {
    setStatusIndice("Atualizando...")
    try {
      const n = await atualizarIndice()
      setStatusIndice(`Índice atualizado (${n} musicais).`)
    } catch (e) {
      console.error(e)
      setStatusIndice("Não foi possível atualizar o índice. Tente de novo.")
    }
  }

  if (!carregado) return <p style={{ color: "#888" }}>Carregando...</p>

  return (
    <>
      <div ref={topo} style={{ scrollMarginTop: "90px" }} />

      {salvo && (
        <div style={{ ...estiloCaixa, background: "#fffbe6", borderColor: "#F5C518" }}>
          <p style={{ fontSize: "16px", fontWeight: "700", margin: "0 0 6px" }}>
            {salvo.nome} foi salvo. <Link to={`/teatro/${salvo.id}`} style={{ color: "#0a2c59" }}>Ver página</Link>
          </p>
          <p style={{ fontSize: "14px", color: "#555", margin: "0 0 12px", lineHeight: 1.5 }}>
            Se ele tem musical em cartaz, atualize o índice para a cidade aparecer certa no carrossel da Home.
          </p>
          <button className="btn-comentar" onClick={rodarIndice} disabled={statusIndice === "Atualizando..."}>Atualizar índice da Home</button>
          {statusIndice && <p style={{ fontSize: "14px", margin: "10px 0 0" }}>{statusIndice}</p>}
        </div>
      )}

      {!form ? (
        <button className="btn-comentar" style={{ marginBottom: "24px" }} onClick={() => abrir(VAZIO)}>Cadastrar teatro</button>
      ) : (
        <div style={estiloCaixa}>
          <h2 style={estiloTitulo}>{editando ? `Editar ${editando.nomeOficial}` : "Cadastrar teatro"}</h2>

          <Campo rotulo="Nome oficial (o atual)">
            <input type="text" value={form.nomeOficial} onChange={(e) => mudar("nomeOficial", e.target.value)} style={estiloCampo} />
          </Campo>
          {nomeMudou && (
            <label style={{ display: "flex", gap: "8px", alignItems: "center", fontSize: "14px", color: "#444", margin: "-4px 0 14px", cursor: "pointer" }}>
              <input type="checkbox" checked={form.guardarNome} onChange={(e) => mudar("guardarNome", e.target.checked)} />
              Guardar "{editando.nomeOficial}" em Outros nomes
            </label>
          )}

          <Campo rotulo="Outros nomes (um por linha)" ajuda="Nomes antigos, de patrocinador ou outras grafias usadas nos musicais. Todos levam para a mesma página.">
            <textarea value={form.aliases} onChange={(e) => mudar("aliases", e.target.value)} rows={3} style={{ ...estiloCampo, resize: "vertical", lineHeight: 1.5 }} />
          </Campo>
          <Campo rotulo="Endereço">
            <input type="text" value={form.endereco} onChange={(e) => mudar("endereco", e.target.value)} placeholder="ex: Rua Augusta, 2823" style={estiloCampo} />
          </Campo>
          <Campo rotulo="Bairro">
            <input type="text" value={form.bairro} onChange={(e) => mudar("bairro", e.target.value)} style={estiloCampo} />
          </Campo>

          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))", gap: "0 12px" }}>
            <Campo rotulo="Cidade">
              <input type="text" value={form.cidade} onChange={(e) => mudar("cidade", e.target.value)} placeholder="ex: São Paulo" style={estiloCampo} />
            </Campo>
            <Campo rotulo="Estado">
              <select value={form.uf} onChange={(e) => mudar("uf", e.target.value)} style={estiloCampo}>
                {UFS.map((uf) => <option key={uf} value={uf}>{uf}</option>)}
                <option value={FORA}>Fora do Brasil</option>
              </select>
            </Campo>
            {form.uf === FORA && (
              <Campo rotulo="País">
                <input type="text" value={form.pais} onChange={(e) => mudar("pais", e.target.value)} style={estiloCampo} />
              </Campo>
            )}
          </div>

          <Campo rotulo="Salas (uma por linha, opcional)" ajuda="Só para teatros com mais de uma sala. Aparecem no envio das fotos da plateia. Mudar o nome de uma sala não muda as fotos já enviadas.">
            <textarea value={form.salas} onChange={(e) => mudar("salas", e.target.value)} rows={2} style={{ ...estiloCampo, resize: "vertical", lineHeight: 1.5 }} />
          </Campo>
          <label style={{ display: "flex", gap: "8px", alignItems: "center", fontSize: "14px", color: "#444", marginBottom: "18px", cursor: "pointer" }}>
            <input type="checkbox" checked={form.palcoVariavel} onChange={(e) => mudar("palcoVariavel", e.target.checked)} />
            A plateia muda a cada espetáculo (separa as fotos por musical)
          </label>

          {erro && <p role="alert" style={{ fontSize: "15px", color: "#cc0000", margin: "0 0 14px", lineHeight: 1.5 }}>{erro}</p>}

          <div style={{ display: "flex", gap: "12px", flexWrap: "wrap" }}>
            <button className="btn-comentar" onClick={salvar} disabled={salvando}>{salvando ? "Salvando..." : "Salvar teatro"}</button>
            <button className="btn-sair" onClick={() => { setForm(null); setEditando(null); setErro("") }} disabled={salvando}>Cancelar</button>
          </div>
        </div>
      )}

      <div style={estiloCaixa}>
        <h2 style={estiloTitulo}>Teatros cadastrados ({teatros.length})</h2>
        <input type="search" value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar por nome, bairro ou cidade" aria-label="Buscar teatro cadastrado" style={{ ...estiloCampo, marginBottom: "8px" }} />
        {encontrados.length === 0 && <p style={{ fontSize: "15px", color: "#888" }}>Nenhum teatro encontrado.</p>}
        {(todosCadastrados || busca.trim() ? encontrados : encontrados.slice(0, LIMITE)).map((t) => (
          <div key={t.id} style={{ borderTop: "1px solid #f0f0ec", padding: "12px 0", display: "flex", alignItems: "center", gap: "12px" }}>
            <div style={{ flex: 1, minWidth: 0 }}>
              <p style={{ fontSize: "16px", fontWeight: "700", margin: "0 0 2px" }}>{t.nomeOficial}</p>
              <p style={{ fontSize: "14px", color: "#777", margin: 0 }}>{[t.endereco, t.bairro, t.cidade].filter(Boolean).join(" · ")}</p>
            </div>
            <button style={{ ...estiloBotaoLeve, flexShrink: 0 }} onClick={() => editar(t)}>Editar</button>
          </div>
        ))}
        {!busca.trim() && encontrados.length > LIMITE && (
          <button style={{ ...estiloBotaoLeve, marginTop: "8px" }} onClick={() => setTodosCadastrados((v) => !v)}>
            {todosCadastrados ? "Mostrar menos" : `Mostrar todos os ${encontrados.length} cadastrados`}
          </button>
        )}
      </div>

      <div style={estiloCaixa}>
        <h2 style={estiloTitulo}>Sem cadastro{indice ? ` (${pendentes.length})` : ""}</h2>
        {indiceFalhou ? (
          <p style={{ fontSize: "15px", color: "#cc0000", margin: 0 }}>A lista de musicais não carregou. Recarregue a página.</p>
        ) : !indice ? (
          <p style={{ fontSize: "15px", color: "#888", margin: 0 }}>Carregando...</p>
        ) : pendentes.length === 0 ? (
          <p style={{ fontSize: "15px", color: "#555", margin: 0 }}>Todos os teatros citados em musicais estão cadastrados.</p>
        ) : (
          <>
            <p style={{ fontSize: "14px", color: "#666", margin: "0 0 8px", lineHeight: 1.5 }}>
              Nomes escritos em musicais que ainda não têm teatro cadastrado, dos mais citados para os menos citados. Se for erro de digitação, corrija no musical.
            </p>
            {(todosPendentes ? pendentes : pendentes.slice(0, LIMITE)).map((p) => (
              <div key={p.nome} style={{ borderTop: "1px solid #f0f0ec", padding: "12px 0" }}>
                <p style={{ fontSize: "16px", fontWeight: "700", margin: "0 0 2px" }}>{p.nome}</p>
                <p style={{ fontSize: "14px", color: "#777", margin: "0 0 8px" }}>
                  {p.titulos.slice(0, 3).join(", ")}{p.titulos.length > 3 ? ` e mais ${p.titulos.length - 3}` : ""}
                </p>
                <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                  <button style={estiloBotaoLeve} onClick={() => abrir({ ...VAZIO, nomeOficial: p.nome })}>Cadastrar</button>
                  {p.parecidos.map((t) => (
                    <button key={t.id} style={estiloBotaoLeve} onClick={() => editar(t, p.nome)}>É o mesmo que {t.nomeOficial}</button>
                  ))}
                </div>
              </div>
            ))}
            {pendentes.length > LIMITE && (
              <button style={{ ...estiloBotaoLeve, marginTop: "8px" }} onClick={() => setTodosPendentes((v) => !v)}>
                {todosPendentes ? "Mostrar menos" : `Mostrar todos os ${pendentes.length} sem cadastro`}
              </button>
            )}
          </>
        )}
      </div>
    </>
  )
}
