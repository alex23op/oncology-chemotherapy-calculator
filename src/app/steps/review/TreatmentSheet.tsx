// Fișa de tratament tipărită (pasul 6): aceeași structură și aceleași clase ca fișa actuală
// (medical-print.css). Fișele zilelor 8/15 urmează, fiecare pe pagină nouă.
import { Fragment } from "react";
import { FOOTER_ALPHA, FOOTER_LIMITS, footerLine, NO_PREMED, sheetViews, type SheetView } from "@/core/sheetView";

function Kv({ label, value, wide }: { label: string; value: string; wide?: boolean }) {
  return (
    <>
      <th scope="row" className="ms-k">
        {label}
      </th>
      <td className="ms-v" colSpan={wide ? 3 : undefined}>
        {value ? wide ? <strong>{value}</strong> : value : <span className="ms-blank" />}
      </td>
    </>
  );
}

/** Căsuța „Adm.” și ora: una singură sau câte una pe zi, pe același rând în ambele coloane (02.01.2027). */
const Box = ({ days }: { days: number[] }) => (
  <td className="ms-chk">
    {days.length
      ? days.map((d) => (
          <div key={d} className="ms-day">
            <span>Z{d}</span>&nbsp;☐
          </div>
        ))
      : "☐"}
  </td>
);
const Time = ({ days }: { days: number[] }) => (
  <td className="ms-time">
    {days.length
      ? days.map((d) => (
          <div key={d} className="ms-day">
            …… / ……
          </div>
        ))
      : "…… / ……"}
  </td>
);

function Premeds({ rows, days }: { rows: SheetView["premeds"]; days: number[] }) {
  if (!rows) return <p className="ms-unchosen">{NO_PREMED}</p>;
  // un <tbody> pe PEV, ca un PEV să nu se rupă între pagini (09.12.2026)
  const blocks: NonNullable<SheetView["premeds"]>[] = [];
  for (const r of rows) {
    if (r.kind === "group" || !blocks.length) blocks.push([]);
    blocks[blocks.length - 1].push(r);
  }
  // tratament pe mai multe zile la rând: câte o căsuță pentru fiecare zi, la fiecare medicament
  const many = days.length > 1;
  const h = many ? 2 : undefined;
  const span = 4 + (days.length || 1);
  return (
    <table className="ms-table">
      <thead>
        <tr>
          {many ? <th colSpan={days.length}>Adm.</th> : <th className="ms-chk">Adm.</th>}
          <th rowSpan={h}>Medicament</th>
          <th rowSpan={h} className="ms-w-premed">Doză</th>
          <th rowSpan={h} className="ms-w-route">Cale</th>
          <th rowSpan={h} className="ms-w-note">Observații</th>
        </tr>
        {many && (
          <tr>
            {days.map((d) => (
              <th key={d} className="ms-chk-day">
                Z{d}
              </th>
            ))}
          </tr>
        )}
      </thead>
      {blocks.map((b, bi) => (
        <tbody key={bi} className="ms-pev">
          {b.map((r, i) =>
            r.kind === "group" ? (
              <tr key={i} className="ms-sub">
                <td colSpan={span}>{r.text}</td>
              </tr>
            ) : r.kind === "note" ? (
              <tr key={i}>
                <td colSpan={span} className="ms-note-row">
                  {r.text}
                </td>
              </tr>
            ) : (
              <tr key={i}>
                {many ? (
                  days.map((d) => (
                    <td key={d} className="ms-chk ms-chk-day">
                      ☐
                    </td>
                  ))
                ) : (
                  <td className="ms-chk">☐</td>
                )}
                <td>{r.name}</td>
                <td className="ms-c">
                  <strong>{r.dose}</strong>
                  {r.doseNote && <div className="ms-total">{r.doseNote}</div>}
                </td>
                <td className="ms-c">{r.route}</td>
                {/* o căsuță de observații pe PEV, întinsă pe toate medicamentele lui */}
                {r.noteSpan === 0 ? null : (
                  <td rowSpan={r.noteSpan || 1} className="ms-pev-obs">
                    {r.note}
                  </td>
                )}
              </tr>
            ),
          )}
        </tbody>
      ))}
    </table>
  );
}

/** „Glucoză 5% 500 mL”: volumul rămâne pe un singur rând. */
function Solvent({ text }: { text: string }) {
  const m = /^(.*) (\S+ mL)$/.exec(text);
  return m ? (
    <>
      {m[1]} <span className="ms-nowrap">{m[2]}</span>
    </>
  ) : (
    <>{text}</>
  );
}

function Drugs({ v }: { v: SheetView }) {
  return (
      <table className="ms-table">
        <thead>
          <tr>
            <th className="ms-w-nr">Nr.</th>
            <th>Medicament</th>
            <th className="ms-w-dose">Doză schemă</th>
            <th className="ms-w-dose">Doză finală</th>
            <th className="ms-w-solv">Solvent</th>
            <th className="ms-w-dur">Durată</th>
            <th className="ms-chk">Adm.</th>
            <th className="ms-w-time">Ora început / sfârșit</th>
          </tr>
        </thead>
        <tbody>
          {v.drugs.map((d) => (
            <Fragment key={d.nr}>
            <tr className={d.observation ? "ms-has-note" : undefined}>
              <td className="ms-c">{d.nr}</td>
              <td>
                <strong>{d.name}</strong>
                <div className="ms-sm">{d.sub}</div>
                {d.warning && <div className="ms-warn">{d.warning}</div>}
                {d.notes && <div className="ms-sm ms-it">{d.notes}</div>}
              </td>
              <td className="ms-c">{d.schemeDose}</td>
              <td className="ms-c">
                <strong>{d.finalDose}</strong>
                {d.doseTotal && <div className={d.doseTotal.pump ? "ms-total ms-pump" : "ms-total"}>{d.doseTotal.text}</div>}
              </td>
              <td>
                <Solvent text={d.solvent} />
              </td>
              <td className="ms-c">{d.duration}</td>
              <Box days={d.days} />
              <Time days={d.days} />
            </tr>
            {d.observation && (
              <tr className="ms-drug-note">
                <td />
                <td colSpan={7}>
                  <div>
                    <strong>Observații:</strong> {d.observation}
                  </div>
                </td>
              </tr>
            )}
            </Fragment>
          ))}
        </tbody>
      </table>
  );
}

function OneSheet({ v, pageBreak }: { v: SheetView; pageBreak: boolean }) {
  return (
    <div className={`medical-sheet-print ms${pageBreak ? " ms-page" : ""}`} data-testid={`sheet-day-${v.day}`}>
      <header className="ms-head">
        <div>
          <h1>Fișă de tratament chimioterapic</h1>
          <div className="ms-regimen">{v.regimenLine}</div>
        </div>
        <div className="ms-cycle">
          <span>Ciclul</span>
          <strong>{v.cycle}</strong>
          {v.cycles ? <small>din {v.cycles}</small> : null}
        </div>
      </header>
      <section className="ms-sec">
        <h2>Date pacient</h2>
        <table className="ms-kv">
          <tbody>
            {v.patientRows.map((row, i) => (
              <tr key={i}>
                {row.map(([label, value]) => (
                  <Kv key={label} label={label} value={value} wide={row.length === 1} />
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </section>
      <section className="ms-sec">
        <h2>Premedicație și îngrijiri suportive</h2>
        <Premeds rows={v.premeds} days={v.days} />
      </section>
      <section className="ms-sec">
        <h2>Protocol chimioterapie</h2>
        <Drugs v={v} />
      </section>
      <section className="ms-sec ms-keep">
        <h2>Observații</h2>
        {v.clinicalNotes ? (
          // textul medicului, apoi două rânduri libere pentru scris de mână (30.12.2026)
          <div className="ms-obs ms-obs-text" data-testid="sheet-note">
            <div>{v.clinicalNotes}</div>
            <div className="ms-obs-line" />
            <div className="ms-obs-line" />
          </div>
        ) : (
          <div className="ms-obs" />
        )}
      </section>
      <section className="ms-sec ms-keep">
        <h2>Certificare și validare</h2>
        <div className="ms-sign">
          {["Medic", "Asistent medical", "Farmacist"].map((role) => (
            <div key={role} className="ms-sign-box">
              <div className="ms-sign-role">{role}</div>
              <div className="ms-sign-name" />
              <div className="ms-sign-line">Semnătură și parafă</div>
            </div>
          ))}
        </div>
      </section>
      <footer className="ms-foot">
        {footerLine(v)}
        <br />
        {FOOTER_ALPHA}
        <br />
        {FOOTER_LIMITS}
      </footer>
    </div>
  );
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export default function TreatmentSheet({ treatmentData }: { treatmentData: any }) {
  if (!Array.isArray(treatmentData?.calculatedDrugs) || treatmentData.calculatedDrugs.length === 0)
    return (
      <div className="text-center py-8">
        <p className="text-muted-foreground">Nu s-au calculat medicamente</p>
      </div>
    );
  return (
    <>
      {sheetViews(treatmentData).map((v, i) => (
        <Fragment key={v.day}>
          <OneSheet v={v} pageBreak={i > 0} />
        </Fragment>
      ))}
    </>
  );
}
