import { useEffect, useState } from 'react'
import { apiGet, apiPost, isDemo, PUBLIC_DEMO } from '../api.js'
import Icon from '../components/Icons.jsx'

const emptyMedicine = () => ({ name: '', strength: '', dosage: '', duration: '', instructions: '' })

const initialForm = () => ({
  patient_name: '', patient_age: '', patient_sex: 'Male', patient_phone: '',
  symptoms: '', diagnosis: '', allergies: '', advice: '', medicines: [emptyMedicine()],
})

function formatDate(value) {
  if (!value) return '—'
  return new Date(value.replace(' ', 'T') + 'Z').toLocaleString('en-IN', {
    day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit',
  })
}

function PrescriptionLetter({ prescription }) {
  if (!prescription) return null
  const { patient, hospital, medicines } = prescription
  return <article className="prescription-letter" aria-label="Hospital letterhead prescription">
    <header className="letterhead">
      <div className="letterhead-mark"><span>+</span></div>
      <div><h1>{hospital.name}</h1><p>{hospital.address}</p><p>{hospital.phone} · {hospital.email}</p></div>
      <div className="letterhead-meta"><b>MEDICAL PRESCRIPTION</b><span>{prescription.prescription_no}</span><small>Issued {formatDate(prescription.issued_on)}</small></div>
    </header>

    <section className="letter-patient">
      <div><span>Patient name</span><b>{patient.name}</b></div>
      <div><span>Age / Sex</span><b>{patient.age} years / {patient.sex}</b></div>
      <div><span>Phone</span><b>{patient.phone || '—'}</b></div>
    </section>

    <section className="letter-section"><span>Clinical notes</span><p><b>Symptoms:</b> {prescription.symptoms}</p><p><b>Diagnosis:</b> {prescription.diagnosis}</p></section>

    <section className="letter-section"><span>Rx</span>
      <table className="letter-medicines"><thead><tr><th>#</th><th>Medicine</th><th>Dosage</th><th>Duration</th><th>Instructions</th></tr></thead>
        <tbody>{medicines.map((medicine) => <tr key={medicine.line_no}>
          <td>{medicine.line_no}</td><td><b>{medicine.name}</b><small>{medicine.strength}</small></td>
          <td>{medicine.dosage}</td><td>{medicine.duration}</td><td>{medicine.instructions || '—'}</td>
        </tr>)}</tbody>
      </table>
    </section>

    {prescription.advice && <section className="letter-section"><span>Advice</span><p>{prescription.advice}</p></section>}
    <footer className="letter-footer"><span>Issued electronically by {prescription.doctor_name}</span><span><b>{prescription.doctor_name}</b><small>{prescription.doctor_designation || 'Prescribing doctor'}</small></span></footer>
  </article>
}

function PrescriptionList({ prescriptions, selectedId, onSelect, loading }) {
  if (loading) return <div className="clinical-empty">Loading prescriptions…</div>
  if (!prescriptions.length) return <div className="clinical-empty">No prescriptions have been issued yet.</div>
  return <div className="prescription-list">{prescriptions.map((item) => <button key={item.prescription_id}
    className={item.prescription_id === selectedId ? 'selected' : ''} onClick={() => onSelect(item.prescription_id)}>
    <span className="rx-list-icon">Rx</span><span><b>{item.patient_name}</b><small>{item.prescription_no} · {item.patient_age} yrs · {item.patient_sex}</small><small>{item.diagnosis}</small></span>
    <span className="rx-list-end"><em>{item.medicine_count} {item.medicine_count === 1 ? 'medicine' : 'medicines'}</em><small>{formatDate(item.issued_on)}</small><Icon name="chevron" size={15} /></span>
  </button>)}</div>
}

function PublicDemoNote() {
  if (!PUBLIC_DEMO) return null
  return <p className="clinical-safety"><Icon name="audit" size={15} /> Public demo: enter made-up patients only. Your prescriptions show only in this browser and are cleared every night. AI drafts are written by Google Gemini, which may use what you type.</p>
}

function DoctorWorkspace({ user, prescriptions, selected, setSelected, refresh }) {
  const [form, setForm] = useState(initialForm)
  const [busy, setBusy] = useState(false)
  const [drafting, setDrafting] = useState(false)
  const [message, setMessage] = useState(null)
  const [aiNotes, setAiNotes] = useState([])

  const changeMedicine = (index, field, value) => setForm((current) => ({ ...current,
    medicines: current.medicines.map((medicine, line) => line === index ? { ...medicine, [field]: value } : medicine),
  }))
  const removeMedicine = (index) => setForm((current) => ({ ...current, medicines: current.medicines.filter((_, line) => line !== index) }))

  const submit = async (event) => {
    event.preventDefault(); setBusy(true); setMessage(null)
    try {
      const { allergies, ...prescription } = form
      const created = await apiPost('ops/prescriptions', { ...prescription, patient_age: Number(form.patient_age) })
      setSelected(created); setForm(initialForm()); setMessage(`Prescription ${created.prescription_no} issued successfully.`); refresh()
    } catch (error) { setMessage(error.message || 'Could not issue the prescription.') }
    finally { setBusy(false) }
  }

  const draftWithAi = async () => {
    if (!form.patient_age || !form.symptoms.trim() || !form.diagnosis.trim()) {
      setMessage('Enter age, symptoms and diagnosis before asking AI for a draft.'); return
    }
    setDrafting(true); setMessage(null); setAiNotes([])
    try {
      const draft = await apiPost('ops/prescriptions/ai-draft', {
        patient_age: Number(form.patient_age), patient_sex: form.patient_sex,
        symptoms: form.symptoms, diagnosis: form.diagnosis, allergies: form.allergies,
      })
      setForm((current) => ({
        ...current,
        medicines: draft.medicines.length ? draft.medicines : current.medicines,
        advice: draft.advice || current.advice,
      }))
      setAiNotes(draft.review_notes || [])
      setMessage('AI draft loaded successfully. Review every medicine, dosage and duration before issuing.')
    } catch (error) { setMessage(error.message || 'Could not create an AI draft.') }
    finally { setDrafting(false) }
  }

  return <div className="clinical-page">
    <div className="clinical-heading"><div><span className="eyebrow">Doctor portal</span><h1>Consultation & prescription</h1><p>Record the patient’s visit and issue a clear medication plan.</p></div><div className="clinical-doctor"><span>{user.name.split(' ').map((word) => word[0]).slice(0, 2).join('')}</span><div><b>{user.name}</b><small>{user.designation}</small></div></div></div>
    <p className="clinical-safety"><Icon name="audit" size={15} /> AI can draft medicines, dosage and duration from the doctor’s clinical inputs. It never issues a prescription—review and edit every field before issuing.</p>
    <PublicDemoNote />
    {message && <p className={`clinical-message ${message.includes('successfully') ? 'success' : 'error'}`}>{message}</p>}
    <div className="doctor-layout">
      <form className="clinical-card prescription-form" onSubmit={submit}>
        <div className="clinical-card-head"><div><span className="eyebrow">New prescription</span><h2>Patient details</h2></div><span className="required-note">* Required</span></div>
        <div className="patient-fields">
          <label className="field wide"><span>Patient name *</span><input required value={form.patient_name} onChange={(e) => setForm({ ...form, patient_name: e.target.value })} placeholder="Full name" /></label>
          <label className="field"><span>Age *</span><input required type="number" min="0" max="120" value={form.patient_age} onChange={(e) => setForm({ ...form, patient_age: e.target.value })} placeholder="Years" /></label>
          <label className="field"><span>Sex *</span><select value={form.patient_sex} onChange={(e) => setForm({ ...form, patient_sex: e.target.value })}><option>Male</option><option>Female</option><option>Other</option></select></label>
          <label className="field wide"><span>Phone number</span><input value={form.patient_phone} onChange={(e) => setForm({ ...form, patient_phone: e.target.value })} placeholder="Optional contact number" /></label>
          <label className="field wide"><span>Symptoms & history *</span><textarea required value={form.symptoms} onChange={(e) => setForm({ ...form, symptoms: e.target.value })} placeholder="Presenting symptoms, onset, relevant history…" /></label>
          <label className="field wide"><span>Diagnosis *</span><textarea required value={form.diagnosis} onChange={(e) => setForm({ ...form, diagnosis: e.target.value })} placeholder="Clinical diagnosis" /></label>
          <label className="field wide"><span>Allergies / contraindications</span><textarea value={form.allergies} onChange={(e) => setForm({ ...form, allergies: e.target.value })} placeholder="Optional, but include known allergies or contraindications before requesting an AI draft" /></label>
        </div>
        <div className="medicine-editor"><div className="medicine-editor-head"><div><span className="eyebrow">Medication plan</span><h2>Rx medicines</h2></div><div className="medicine-editor-actions"><button type="button" className="btn ai-draft-btn" disabled={drafting} onClick={draftWithAi}><Icon name="insights" size={15} /> {drafting ? 'Drafting with AI…' : 'Draft with AI'}</button><button type="button" className="btn secondary" onClick={() => setForm({ ...form, medicines: [...form.medicines, emptyMedicine()] })}><Icon name="plus" size={15} /> Add medicine</button></div></div>
          {form.medicines.map((medicine, index) => <div className="medicine-row" key={index}>
            <span className="medicine-number">{index + 1}</span><label><span>Medicine *</span><input required value={medicine.name} onChange={(e) => changeMedicine(index, 'name', e.target.value)} placeholder="e.g. Paracetamol" /></label>
            <label><span>Strength *</span><input required value={medicine.strength} onChange={(e) => changeMedicine(index, 'strength', e.target.value)} placeholder="500 mg" /></label>
            <label><span>Dosage *</span><input required value={medicine.dosage} onChange={(e) => changeMedicine(index, 'dosage', e.target.value)} placeholder="1-0-1 after food" /></label>
            <label><span>Duration *</span><input required value={medicine.duration} onChange={(e) => changeMedicine(index, 'duration', e.target.value)} placeholder="5 days" /></label>
            <label className="medicine-instructions"><span>Instructions</span><input value={medicine.instructions} onChange={(e) => changeMedicine(index, 'instructions', e.target.value)} placeholder="Optional notes" /></label>
            <button type="button" className="remove-medicine" disabled={form.medicines.length === 1} onClick={() => removeMedicine(index)} aria-label={`Remove medicine ${index + 1}`}><Icon name="close" size={15} /></button>
          </div>)}
        </div>
        {aiNotes.length > 0 && <aside className="ai-review-notes"><span><Icon name="audit" size={15} /> AI review checks</span><ul>{aiNotes.map((note, index) => <li key={index}>{note}</li>)}</ul></aside>}
        <label className="field"><span>Additional advice</span><textarea value={form.advice} onChange={(e) => setForm({ ...form, advice: e.target.value })} placeholder="Diet, rest, follow-up or warning signs…" /></label>
        <div className="prescription-actions"><span>Issuing a prescription makes it available to reception for printing.</span><button className="btn" disabled={busy}>{busy ? 'Issuing…' : 'Issue prescription'} <Icon name="arrow" size={15} /></button></div>
      </form>
      <aside className="clinical-card recent-prescriptions"><div className="clinical-card-head"><div><span className="eyebrow">Your history</span><h2>Recently issued</h2></div><span>{prescriptions.length}</span></div><PrescriptionList prescriptions={prescriptions} selectedId={selected?.prescription_id} onSelect={(id) => apiGet(`ops/prescriptions/${id}`).then(setSelected).catch((error) => setMessage(error.message))} loading={false} />{selected && <div className="doctor-issued"><b>{selected.prescription_no}</b><small>Issued to reception for hospital-letterhead printing.</small></div>}</aside>
    </div>
  </div>
}

function ReceptionWorkspace({ prescriptions, selected, setSelected, loading, refresh }) {
  const [message, setMessage] = useState(null)
  const [printing, setPrinting] = useState(false)
  const selectPrescription = async (id) => { try { setSelected(await apiGet(`ops/prescriptions/${id}`)); setMessage(null) } catch (error) { setMessage(error.message) } }
  const print = async () => {
    if (!selected) return
    setPrinting(true); setMessage(null)
    try {
      if (!isDemo()) await apiPost(`ops/prescriptions/${selected.prescription_id}/print`)
      window.print(); refresh()
    }
    catch (error) { setMessage(error.message || 'Could not prepare the prescription for printing.') }
    finally { setPrinting(false) }
  }
  return <div className="clinical-page">
    <div className="clinical-heading"><div><span className="eyebrow">Reception portal</span><h1>Prescription print desk</h1><p>Open the doctor-issued prescription and print it on the hospital letterhead.</p></div><span className="print-queue-count">{prescriptions.length}<small>available to print</small></span></div>
    <PublicDemoNote />
    {message && <p className="clinical-message error">{message}</p>}
    <div className="reception-layout"><section className="clinical-card print-queue"><div className="clinical-card-head"><div><span className="eyebrow">Issued prescriptions</span><h2>Print queue</h2></div><button className="text-button" onClick={refresh}>Refresh</button></div><PrescriptionList prescriptions={prescriptions} selectedId={selected?.prescription_id} onSelect={selectPrescription} loading={loading} /></section>
      <section className="prescription-preview"><div className="preview-actions"><div><span className="eyebrow">Letterhead preview</span><h2>{selected ? selected.prescription_no : 'Select a prescription'}</h2></div><button className="btn" disabled={!selected || printing} onClick={print}><Icon name="reports" size={16} /> {printing ? 'Preparing…' : 'Print prescription'}</button></div>{selected ? <PrescriptionLetter prescription={selected} /> : <div className="clinical-empty preview-empty">Choose a prescription from the print queue to preview the letterhead.</div>}</section>
    </div>
  </div>
}

export default function PrescriptionWorkspace({ user }) {
  const [prescriptions, setPrescriptions] = useState([])
  const [selected, setSelected] = useState(null)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState(null)
  const refresh = async () => {
    setLoading(true); setLoadError(null)
    try { setPrescriptions((await apiGet('ops/prescriptions')).prescriptions) }
    catch (error) { setLoadError(error.message || 'Could not load prescriptions.') }
    finally { setLoading(false) }
  }
  useEffect(() => { refresh() }, [])

  if (loadError) return <div className="clinical-page"><p className="clinical-message error">{loadError}</p><button className="text-button" onClick={refresh}>Try again</button></div>
  if (user.role === 'doctor') return <DoctorWorkspace user={user} prescriptions={prescriptions} selected={selected} setSelected={setSelected} refresh={refresh} />
  return <ReceptionWorkspace prescriptions={prescriptions} selected={selected} setSelected={setSelected} loading={loading} refresh={refresh} />
}
