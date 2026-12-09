import { useEffect, useState } from "react";
import { Palette } from "lucide-react";

const themes = [
  { id: "meadow", name: "Meadow" },
  { id: "moonlight", name: "Moonlight" },
  { id: "rose", name: "Rose Cottage" },
  { id: "lavender", name: "Lavender Fields" },
  { id: "sepia", name: "Old Library" },
  { id: "seaside", name: "Seaside" },
];

function ThemeSelector() {
  const [theme, setTheme] = useState(() => {
    const saved = localStorage.getItem("theme");

    return themes.find((item) => item.id === saved)?.id
      ?? "meadow";
  });

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem("theme", theme);
  }, [theme]);

  return (
    <div
      className="flex items-center gap-2 rounded-full px-3 py-2"
      style={{
        background: "var(--surface)",
        border: "1px solid var(--border)",
      }}
    >
      <Palette size={16} />

      <select
        aria-label="Choose theme"
        value={theme}
        onChange={(event) => setTheme(event.target.value)}
        className="cursor-pointer text-sm"
        style={{
          background: "var(--surface)",
        }}
      >
        {themes.map((item) => (
          <option key={item.id} value={item.id}>
            {item.name}
          </option>
        ))}
      </select>
    </div>
  );
}

export default ThemeSelector;