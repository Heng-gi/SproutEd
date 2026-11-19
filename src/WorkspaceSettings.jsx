import React, {useState} from "react";
import {ArrowUpRight, Download, Info, Languages, PanelTop, Sparkles, Trash2, Vault} from "lucide-react";
import {useLanguage} from "./language";

const sections = [
  ["Appearance", PanelTop],
  ["Language", Languages],
  ["Assistant and search", Sparkles],
  ["Privacy & data", Vault],
  ["About", Info],
];

function Row({label, detail, children}) {
  return <div className="setting-row">
    <div><h3>{label}</h3>{detail && <p>{detail}</p>}</div>
    {children}
  </div>;
}

export function WorkspaceSettings({preferences, themeColor, changePreference, resetAccent, exportData, openTrash}) {
  const {t, language, toggleLanguage} = useLanguage();
  const [section, setSection] = useState("Appearance");

  function content() {
    switch (section) {
      case "Appearance": return <>
        <Row label={t("Theme")}>
          <select aria-label={t("Theme")} value={preferences.theme} onChange={e => changePreference("theme", e.target.value)}>
            <option value="light">{t("Light")}</option>
            <option value="dark">{t("Dark")}</option>
            <option value="system">{t("System")}</option>
          </select>
        </Row>
        <Row label={t("Theme color")} detail={t("Applies to the active navigation icon.")}>
          <div className="theme-color-controls">
            <input type="color" aria-label={t("Theme color")} value={themeColor}
              onChange={e => changePreference("accent", e.target.value)}/>
            <button type="button" className="setting-button" disabled={!preferences.accent} onClick={resetAccent}>{t("Reset to default")}</button>
          </div>
        </Row>
        <Row label={t("Text size")} detail={t("Changes the size of reading and conversation text.")}>
          <select aria-label={t("Text size")} value={preferences.fontSize} onChange={e => changePreference("fontSize", Number(e.target.value))}>
            {[16, 17, 18, 20].map(size => <option value={size} key={size}>{size} px</option>)}
          </select>
        </Row>
      </>;
      case "Language": return <Row label={t("Interface language")}>
        <select aria-label={t("Interface language")} value={language} onChange={toggleLanguage}>
          <option value="zh">简体中文</option>
          <option value="en">English</option>
        </select>
      </Row>;
      case "Assistant and search": return <>
        <Row label={t("Assistant")} detail={t("Prepared responses for this prototype.")}><span>{t("Demo assistant")}</span></Row>
        <Row label={t("Search scope")} detail={t("Filter results by course, type or date.")}><span>{t("Workspace")}</span></Row>
      </>;
      case "Privacy & data": return <>
        <p className="settings-note">{t("Prototype changes are stored in this browser. Uploaded file previews last until the page is closed. No live AI requests are sent.")}</p>
        <Row label={t("Workspace export")}>
          <button className="setting-button" onClick={exportData}><Download size={16}/>{t("Export ZIP + JSON")}</button>
        </Row>
        <Row label={t("Archive & Trash")}>
          <button className="setting-button" onClick={openTrash}><Trash2 size={16}/>{t("Open Archive & Trash")}</button>
        </Row>
      </>;
      case "About": return <Row label="AILearner" detail={t("Personal Learning Assistant · Frontend prototype")}>
        <a className="setting-button" href="https://github.com/HKUDS/DeepTutor" target="_blank" rel="noreferrer">
          {t("Explore DeepTutor")}<ArrowUpRight size={16}/>
        </a>
      </Row>;
    }
  }

  return <div className="page workspace-settings">
    <h1>{t("Settings")}</h1>
    <div className="settings-layout">
      <nav aria-label={t("Settings sections")}>
        {sections.map(([name, Icon]) => <button key={name} aria-current={section === name ? "page" : undefined}
          onClick={() => setSection(name)}><Icon size={17} aria-hidden="true"/>{t(name)}</button>)}
      </nav>
      <section className="settings-content" aria-labelledby="settings-section-title">
        <h2 id="settings-section-title">{t(section)}</h2>
        {content()}
      </section>
    </div>
  </div>;
}
