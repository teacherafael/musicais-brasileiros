import { useEffect, useRef, useState } from "react"
import { addDoc, collection, deleteDoc, doc, serverTimestamp, updateDoc } from "firebase/firestore"
import { Link } from "react-router-dom"
import { db } from "../firebase"
import { lerMinhaNota } from "../impressoes"

// Aba "Impressões" do perfil. A lista já chega filtrada do Perfil.jsx:
// o dono recebe todas, o visitante só as públicas, o admin as públicas
// incluindo as que a moderação ocultou.
const estiloAcao = {
  background: "none", border: "none", padding: "4px 0", fontFamily: "var(--fonte-corpo)",
  fontSize: "15px", color: "#555", cursor: "pointer", textDecoration: "underline",
}

function NotaEstrelas({ nota }) {
  return (
    <p role="img" aria-label={`Nota ${String(nota).replace(".", ",")} de 5`} style={{ display: "flex", alignItems: "center", gap: "2px", margin: "0 0 8px", fontSize: "22px", lineHeight: 1 }}>
      {[1, 2, 3, 4, 5].map(i => {
        const parte = nota >= i ? "100%" : nota >= i - 0.5 ? "50%" : "0%"
        return (
          <span key={i} style={{ position: "relative", display: "inline-block", color: "#ddd" }}>
            ★
            <span style={{ position: "absolute", left: 0, top: 0, width: parte, overflow: "hidden", color: "#F5C518" }}>★</span>
          </span>
        )
      })}
    </p>
  )
}

function TextoComLerMais({ texto }) {
  const ref = useRef(null)
  const [aberto, setAberto] = useState(false)
  const [cortado, setCortado] = useState(false)

  useEffect(() => {
    if (aberto) return
    function medir() {
      const el = ref.current
      if (el) setCortado(el.scrollHeight > el.clientHeight + 1)
    }
    medir()
    window.addEventListener("resize", medir)
    return () => window.removeEventListener("resize", medir)
  }, [texto, aberto])

  const corte = aberto ? {} : { display: "-webkit-box", WebkitLineClamp: 4, WebkitBoxOrient: "vertical", overflow: "hidden" }
  return (
    <>
      <p ref={ref} style={{ fontSize: "16px", color: "#333", lineHeight: 1.6, margin: 0, whiteSpace: "pre-wrap", overflowWrap: "anywhere", ...corte }}>{texto}</p>
      {(cortado || aberto) && (
        <button onClick={() => setAberto(p => !p)} style={{ ...estiloAcao, color: "#8a6a00", fontWeight: 600 }}>
          {aberto ? "Ler menos" : "Ler mais"}
        </button>
      )}
    </>
  )
}

export default function AbaImpressoes({ impressoes, setImpressoes, musicais, votos, isProprioPerfil, isAdmin, usuarioLogado, donoId, nomeDono, mostrarToast }) {
  const [confirmandoId, setConfirmandoId] = useState(null)
  const [denunciadas, setDenunciadas] = useState([])
  const [ocupado, setOcupado] = useState(false)

  // Trava os botões durante a gravação e avisa se ela falhar
  async function executar(acao) {
    if (ocupado) return
    setOcupado(true)
    try { await acao() }
    catch (e) {
      console.error("impressões", e)
      mostrarToast("Não foi possível concluir. Tente novamente.")
    } finally { setOcupado(false) }
  }

  const trocar = (id, dados) => setImpressoes(prev => prev.map(i => i.id === id ? { ...i, ...dados } : i))

  const alternarPublico = (item) => executar(async () => {
    const publico = !item.publico
    const nota = publico ? await lerMinhaNota(donoId, item.musicalId) : null
    await updateDoc(doc(db, "impressoes", item.id), { publico, nota, atualizadoEm: serverTimestamp() })
    trocar(item.id, { publico, nota })
  })

  const apagar = (item) => {
    if (!window.confirm("Apagar suas impressões sobre este musical?")) return
    executar(async () => {
      await deleteDoc(doc(db, "impressoes", item.id))
      setImpressoes(prev => prev.filter(i => i.id !== item.id))
    })
  }

  const alternarOculta = (item) => executar(async () => {
    const oculta = !item.oculta
    await updateDoc(doc(db, "impressoes", item.id), { oculta })
    trocar(item.id, { oculta })
  })

  const denunciar = (item, titulo) => executar(async () => {
    await addDoc(collection(db, "relatorios"), {
      tipo: "impressao",
      userId: usuarioLogado.uid,
      nome: usuarioLogado.displayName || "Usuário",
      musicalId: item.musicalId,
      musicalTitulo: titulo,
      impressaoId: item.id,
      perfilId: donoId,
      texto: `Denúncia de impressão no perfil de ${nomeDono || "Usuário"}\nMusical: ${titulo}\nPerfil: https://mcdb.musicalcast.com.br/perfil/${donoId}\n\nTexto denunciado:\n${item.texto}`,
      data: serverTimestamp(),
    })
    setDenunciadas(prev => [...prev, item.id])
    setConfirmandoId(null)
    mostrarToast("Denúncia enviada. Obrigado!")
  })

  if (impressoes.length === 0) return (
    <p className="login-aviso">
      {isProprioPerfil
        ? "Você ainda não escreveu suas impressões. Elas ficam na página de cada musical, logo abaixo das estrelas."
        : "Este usuário não tem impressões públicas."}
    </p>
  )

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "16px", maxWidth: "760px" }}>
      {impressoes.map(item => {
        const musical = musicais[item.musicalId]
        const titulo = musical?.titulo || item.titulo || "Musical"
        // Pública: mostra a nota que os visitantes veem. Privada: o dono vê a própria nota.
        const nota = item.publico ? item.nota : votos.find(v => v.musicalId === item.musicalId)?.estrelas
        const data = item.criadoEm?.toDate?.().toLocaleDateString("pt-BR")
        return (
          <article key={item.id} style={{ display: "flex", gap: "16px", background: "#fff", border: "1px solid #e2ddd2", borderRadius: "12px", padding: "16px" }}>
            {musical?.capa && (
              <Link to={"/musical/" + item.musicalId} style={{ flex: "none" }}>
                <img src={musical.capa.replace("-800.webp", "-400.webp")} alt={titulo} loading="lazy"
                  style={{ width: "72px", aspectRatio: "2 / 3", objectFit: "cover", borderRadius: "6px", display: "block" }} />
              </Link>
            )}
            <div style={{ flex: 1, minWidth: 0 }}>
              <h3 style={{ fontFamily: "var(--fonte-titulo)", fontSize: "20px", fontWeight: 600, lineHeight: 1.2, margin: "0 0 2px" }}>
                <Link to={"/musical/" + item.musicalId} style={{ color: "#1a1a1a", textDecoration: "none" }}>{titulo}</Link>
              </h3>
              {data && <p style={{ fontSize: "14px", color: "#777", margin: "0 0 8px" }}>{data}</p>}
              {nota > 0 && <NotaEstrelas nota={Number(nota)} />}
              <TextoComLerMais texto={item.texto} />

              <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "4px 18px", marginTop: "8px" }}>
                {isProprioPerfil && (
                  <>
                    <span style={{ fontSize: "15px", color: "#666" }}>
                      {item.oculta ? "Ocultada pela moderação: só você vê" : item.publico ? "Visível no seu perfil" : "Só você vê"}
                    </span>
                    {!item.oculta && (
                      <button onClick={() => alternarPublico(item)} disabled={ocupado} style={estiloAcao}>
                        {item.publico ? "Deixar privada" : "Mostrar texto e nota no perfil"}
                      </button>
                    )}
                    <Link to={"/musical/" + item.musicalId} style={estiloAcao}>Editar</Link>
                    <button onClick={() => apagar(item)} disabled={ocupado} style={estiloAcao}>Apagar</button>
                  </>
                )}
                {!isProprioPerfil && isAdmin && (
                  <>
                    {item.oculta && <span style={{ fontSize: "15px", color: "#cc0000" }}>Oculta para o público</span>}
                    <button onClick={() => alternarOculta(item)} disabled={ocupado} style={{ ...estiloAcao, color: "#cc0000" }}>
                      {item.oculta ? "Reexibir" : "Ocultar"}
                    </button>
                  </>
                )}
                {!isProprioPerfil && !isAdmin && usuarioLogado && (
                  denunciadas.includes(item.id)
                    ? <span style={{ fontSize: "15px", color: "#666" }}>Denúncia enviada</span>
                    : confirmandoId === item.id
                      ? <>
                          <span style={{ fontSize: "15px", color: "#444" }}>Denunciar este texto?</span>
                          <button onClick={() => denunciar(item, titulo)} disabled={ocupado} style={{ ...estiloAcao, color: "#cc0000" }}>Sim, denunciar</button>
                          <button onClick={() => setConfirmandoId(null)} style={estiloAcao}>Cancelar</button>
                        </>
                      : <button onClick={() => setConfirmandoId(item.id)} style={{ ...estiloAcao, color: "#777" }}>Denunciar</button>
                )}
              </div>
            </div>
          </article>
        )
      })}
    </div>
  )
}
