import { useA11y } from "./A11yContext";

export default function A11ySwitcher() {
  const { mode, setMode } = useA11y();

  return (
    <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
      <span style={{ fontSize: 11, color: "var(--color-text-secondary)" }}>Доступность:</span>
      <select
        className="input"
        style={{ width: 160, fontSize: 12, padding: "4px 8px" }}
        value={mode}
        onChange={(e) => setMode(e.target.value as any)}
      >
        <option value="default">Обычный</option>
        <option value="high-contrast">Высокий контраст</option>
        <option value="colorblind">Дальтонизм</option>
      </select>
    </div>
  );
}