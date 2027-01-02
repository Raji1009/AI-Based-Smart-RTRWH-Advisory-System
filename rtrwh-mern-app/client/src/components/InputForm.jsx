/**
 * InputForm.jsx — the household input form.
 *
 * It is a "controlled form": every input's value lives in React state in
 * App.jsx, and this component only displays values and reports changes.
 * Field errors coming back from the server are shown under each input.
 */

const FIELDS = [
  { name: "pin_code", label: "PIN code (optional label)", type: "text", step: undefined, hint: "6 digits. Live lookup not integrated yet." },
  { name: "roof_area", label: "Roof area (m²)", type: "number", step: "any" },
  { name: "occupants", label: "Occupants (people)", type: "number", step: "1" },
  { name: "garden_area", label: "Garden area (m²)", type: "number", step: "any" },
  { name: "annual_rainfall", label: "Annual rainfall (mm/year)", type: "number", step: "any" },
  { name: "gw_depth", label: "Groundwater depth (m)", type: "number", step: "any" },
  { name: "ground_slope", label: "Ground slope (%)", type: "number", step: "any" },
];

export default function InputForm({ values, errors, loading, onChange, onSubmit }) {
  return (
    <form className="card" onSubmit={onSubmit}>
      <h2>Your house</h2>
      <p className="muted">
        The form starts with the paper's hypothetical Coimbatore-like example
        house. Press <strong>Calculate</strong>, then change the values to your
        own house.
      </p>

      {FIELDS.slice(0, 2).map((field) => (
        <Field key={field.name} field={field} value={values[field.name]}
               error={errors[field.name]} onChange={onChange} />
      ))}

      <label className="field">
        <span>Roof material</span>
        <select name="roof_material" value={values.roof_material} onChange={onChange}>
          <option value="RCC">RCC (runoff 0.85)</option>
          <option value="Tile">Tile (runoff 0.75)</option>
          <option value="Metal">Metal (runoff 0.90)</option>
        </select>
        {errors.roof_material && <small className="error">{errors.roof_material}</small>}
      </label>

      {FIELDS.slice(2).map((field) => (
        <Field key={field.name} field={field} value={values[field.name]}
               error={errors[field.name]} onChange={onChange} />
      ))}

      <label className="field">
        <span>Soil class</span>
        <select name="soil_class" value={values.soil_class} onChange={onChange}>
          {["Sandy", "Loam", "Red Loam", "Gravel", "Clay"].map((soil) => (
            <option key={soil} value={soil}>{soil}</option>
          ))}
        </select>
        {errors.soil_class && <small className="error">{errors.soil_class}</small>}
      </label>

      <button type="submit" className="primary" disabled={loading}>
        {loading ? "Calculating… (first run trains the ML model)" : "Calculate"}
      </button>
    </form>
  );
}

function Field({ field, value, error, onChange }) {
  return (
    <label className="field">
      <span>{field.label}</span>
      <input
        name={field.name}
        type={field.type}
        step={field.step}
        value={value}
        onChange={onChange}
        inputMode={field.type === "number" ? "decimal" : undefined}
      />
      {field.hint && !error && <small className="muted">{field.hint}</small>}
      {error && <small className="error">{error}</small>}
    </label>
  );
}
