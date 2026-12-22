import { useEffect, useState } from "react"
import { doc, getDoc, setDoc, updateDoc, deleteDoc, serverTimestamp } from "firebase/firestore"
import { db } from "../firebase"
import { lerMinhaNota } from "../impressoes"

// Impressões pessoais sobre um musical.
// Ficam em impressoes/{uid}_{musicalId}, FORA de usuarios/, porque a regra
// geral das subcoleções de usuarios/ deixa qualquer pessoa ler tudo.
// Na página do musical, cada um só vê a própria. As que o autor liberar
// aparecem no perfil dele (ver AbaImpressoes.jsx).
export const LIMITE_IMPRESSAO = 1200

const estiloLink = {
  background: "none", border: "none", padding: "4px 0", fontFamily: "var(--fonte-corpo)",
  fontSize: "15px", color: "#555", cursor: "pointer", textDecoration: "underline",
}

export default function MinhasImpressoes({ musical, usuario, jaVi, votoAtual, mostrarToast }) {
  const uid = usuario?.uid || null
  const musicalId = musical.id
  const [impressao, setImpressao] = useState(null)
  const [carregado, setCarregado] = useState(false)
  const [editando, setEditando] = useState(false)
  const [texto, setTexto] = useState("")
  const [publico, setPublico] = useState(false)
  const [salvando, setSalvando] = useState(false)

  useEffect(() => {
    let cancelado = false
    setImpressao(null); setCarregado(false); setEditando(false); setTexto(""); setPublico(false)
    if (!uid) return
    getDoc(doc(db, "impressoes", `${uid}_${musicalId}`))
      .then(snap => {
        if (cancelado) return
        if (snap.exists()) setImpressao(snap.data())
        setCarregado(true)
      })
      // Se a leitura falhar, o campo não abre: salvar por cima poderia apagar um texto que já existe.
      .catch(e => console.error("Erro ao carregar impressões:", e))
    return () => { cancelado = true }
  }, [uid, musicalId])

  function abrirEditor() {
    setTexto(impressao?.texto || "")
    setPublico(impressao?.publico === true)
    setEditando(true)
  }

  async function salvar() {
    const limpo = texto.trim()
    if (!limpo) return mostrarToast("Escreva alguma coisa antes de salvar.")
    setSalvando(true)
    const ref = doc(db, "impressoes", `${uid}_${musicalId}`)
    try {
      const nota = publico ? await lerMinhaNota(uid, musicalId) : null
      if (impressao) {
        await updateDoc(ref, { texto: limpo, publico, nota, atualizadoEm: serverTimestamp() })
        setImpressao(prev => ({ ...prev, texto: limpo, publico, nota }))
      } else {
        const nova = { userId: uid, musicalId, titulo: musical.titulo || "", texto: limpo, publico, nota, oculta: false }
        await setDoc(ref, { ...nova, criadoEm: serverTimestamp(), atualizadoEm: serverTimestamp() })
        setImpressao(nova)
      }
      setEditando(false)
      mostrarToast("Impressões salvas!")
    } catch (e) {
      console.error("Erro ao salvar impressões:", e)
      mostrarToast("Não foi possível salvar. Tente novamente.")
    } finally {
      setSalvando(false)
    }
  }

  async function apagar() {
    if (!window.confirm("Apagar suas impressões sobre este musical?")) return
    try {
      await deleteDoc(doc(db, "impressoes", `${uid}_${musicalId}`))
      setImpressao(null)
      setEditando(false)
      setTexto("")
      setPublico(false)
      mostrarToast("Impressões apagadas.")
    } catch (e) {
      console.error("Erro ao apagar impressões:", e)
      mostrarToast("Não foi possível apagar. Tente novamente.")
    }
  }

  const aviso = (msg) => <p style={{ fontSize: "15px", color: "#666", margin: 0 }}>{msg}</p>

  let conteudo
  if (!uid) conteudo = aviso("Faça login para guardar suas impressões.")
  else if (!carregado) conteudo = null
  else if (editando || (!impressao && jaVi)) conteudo = (
    <div>
      <p style={{ fontSize: "15px", color: "#555", lineHeight: 1.5, margin: "0 0 12px" }}>
        Suas impressões não aparecem na página do musical. Elas ficam no seu perfil, e você escolhe quem pode ler.
      </p>
      <textarea
        aria-label="Minhas impressões"
        value={texto}
        onChange={e => setTexto(e.target.value)}
        maxLength={LIMITE_IMPRESSAO}
        rows={7}
        placeholder="O que você achou do espetáculo?"
        style={{ width: "100%", boxSizing: "border-box", padding: "12px 14px", border: "1px solid #d9d4c8", borderRadius: "8px", fontFamily: "var(--fonte-corpo)", fontSize: "16px", lineHeight: 1.5, outline: "none", resize: "vertical", background: "#fff" }}
      />
      <p style={{ fontSize: "14px", color: texto.length >= LIMITE_IMPRESSAO ? "#c0392b" : "#777", textAlign: "right", margin: "4px 0 10px" }}>
        {texto.length}/{LIMITE_IMPRESSAO}
      </p>
      <fieldset style={{ border: "none", padding: 0, margin: "0 0 18px" }}>
        <legend style={{ padding: 0, marginBottom: "8px", fontSize: "16px", fontWeight: 600, color: "#1a1a1a" }}>Quem pode ler?</legend>
        {[
          { valor: false, rotulo: "Só eu" },
          { valor: true, rotulo: "Todos que visitarem o meu perfil (texto e nota em estrelas)" },
        ].map(op => (
          <label key={op.rotulo} style={{ display: "flex", alignItems: "center", gap: "10px", padding: "5px 0", fontSize: "16px", color: "#1a1a1a", cursor: "pointer" }}>
            <input type="radio" name={`visibilidade-${musicalId}`} checked={publico === op.valor} onChange={() => setPublico(op.valor)}
              style={{ width: "20px", height: "20px", margin: 0, flex: "none", accentColor: "#0a2c59" }} />
            {op.rotulo}
          </label>
        ))}
        {publico && !votoAtual && (
          <p style={{ fontSize: "15px", color: "#666", lineHeight: 1.5, margin: "6px 0 0" }}>
            Você ainda não deu nota a este musical. Por enquanto, só o texto vai aparecer.
          </p>
        )}
      </fieldset>
      <div style={{ display: "flex", gap: "10px" }}>
        <button className="btn-comentar" onClick={salvar} disabled={salvando}>{salvando ? "Salvando..." : "Salvar"}</button>
        {impressao && <button className="btn-sair" onClick={() => setEditando(false)} disabled={salvando}>Cancelar</button>}
      </div>
    </div>
  )
  else if (impressao) conteudo = (
    <div style={{ background: "#fff", border: "1px solid #e2ddd2", borderRadius: "10px", padding: "16px 18px" }}>
      <p style={{ fontSize: "16px", color: "#333", lineHeight: 1.6, margin: "0 0 12px", whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{impressao.texto}</p>
      <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "6px 18px" }}>
        <span style={{ fontSize: "15px", color: "#666" }}>
          {impressao.oculta ? "Ocultada pela moderação: só você vê" : impressao.publico ? (votoAtual ? "Aparece no seu perfil com a sua nota" : "Aparece no seu perfil") : "Só você vê"}
        </span>
        <button onClick={abrirEditor} style={estiloLink}>Editar</button>
        <button onClick={apagar} style={estiloLink}>Apagar</button>
      </div>
    </div>
  )
  else conteudo = aviso("Marque \"Já vi\" para escrever suas impressões.")

  return (
    <div style={{ margin: "28px 0", maxWidth: "640px" }}>
      <p style={{ fontSize: "13px", fontWeight: "700", color: "var(--cor-titulo)", textTransform: "uppercase", letterSpacing: "1px", marginBottom: "10px" }}>Minhas impressões</p>
      {conteudo}
    </div>
  )
}
