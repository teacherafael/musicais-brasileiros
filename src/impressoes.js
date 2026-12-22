import { doc, getDoc, serverTimestamp, updateDoc } from "firebase/firestore"
import { db } from "./firebase"

// A nota original continua em musicais/{id}/votos/{uid}, que só o dono lê.
// Quando a impressão é pública, uma CÓPIA da nota fica no campo "nota" dela.
// Impressão privada sempre tem nota: null.

export async function lerMinhaNota(uid, musicalId) {
  const snap = await getDoc(doc(db, "musicais", musicalId, "votos", uid))
  return snap.exists() ? Number(snap.data().estrelas) : null
}

// Chamada quando a pessoa muda ou remove a avaliação (Musical.jsx).
export async function sincronizarNota(uid, musicalId, nota) {
  const ref = doc(db, "impressoes", `${uid}_${musicalId}`)
  const snap = await getDoc(ref)
  if (!snap.exists() || snap.data().publico !== true) return
  await updateDoc(ref, { nota, atualizadoEm: serverTimestamp() })
}
