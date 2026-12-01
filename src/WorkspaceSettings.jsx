import React from "react";
import {ArrowLeft, Brain, Download, Info, Languages, PanelTop, Sparkles, Trash2, Vault} from "lucide-react";
import {useLanguage} from "./language";
import {AIModelSettings} from "./AIModelSettings";
import {textSizes, readingSize} from "./theme";
import {PageHeading} from "./PageHeading";
import {LearnerProfileForm} from "./LearningMemoryPanel";

const sections = [
  ["Appearance", PanelTop],
  ["Language", Languages],
  ["AI models", Sparkles],
  ["Learning memory", Brain],
  ["Privacy & data", Vault],
  ["About", Info],
];

function Row({label, detail, children}) {
  return <div className="setting-row">
    <div><h3>{label}</h3>{detail && <p>{detail}</p>}</div>
    {children}
  </div>;
}

export function WorkspaceSettings({connected, modelUser, section, setSection, returnToQuestion, preferences, themeColor, changePreference, resetAccent, exportData, openTrash, modelConfig, updateModelConfig, apiKeys, saveProfile}) {
  const {t, language, toggleLanguage} = useLanguage();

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
        <Row label={t("Text size")} detail={t("Applies to the workspace, documents and conversations.")}>
          <select aria-label={t("Text size")} value={readingSize(preferences.fontSize)} onChange={e => changePreference("fontSize", Number(e.target.value))}>
            {textSizes.map(([size, label]) => <option value={size} key={size}>{t(label)}</option>)}
          </select>
        </Row>
      </>;
      case "Language": return <Row label={t("Interface language")}>
        <select aria-label={t("Interface language")} value={language} onChange={toggleLanguage}>
          <option value="zh">简体中文</option>
          <option value="en">English</option>
        </select>
      </Row>;
      case "AI models": return <>
        {returnToQuestion && <button className="setting-button setup-return" onClick={returnToQuestion}>
          <ArrowLeft size={15}/>{t("Return to study")}
        </button>}
        <AIModelSettings user={modelUser} config={modelConfig} updateConfig={updateModelConfig} keys={apiKeys}
          onReady={returnToQuestion}/>
      </>;
      case "Learning memory": return <LearnerProfileForm preferences={preferences} save={saveProfile}/>;
      case "Privacy & data": return <>
        <p className="settings-note">{t(connected ? "Your course data is stored in PostgreSQL. Uploaded originals are stored on the server." : "Workspace data is stored in this browser. When you use a configured model, the request goes to its API. Keys are excluded from workspace exports.")}</p>
        <Row label={t("Workspace export")}>
          <button className="setting-button" onClick={exportData}><Download size={16}/>{t("Export ZIP + JSON")}</button>
        </Row>
        <Row label={t("Archive & Trash")}>
          <button className="setting-button" onClick={openTrash}><Trash2 size={16}/>{t("Open Archive & Trash")}</button>
        </Row>
      </>;
      case "About": return <Row label="AILearner" detail={t("Read course materials, discuss passages and revisit your learning history.")}/>;
    }
  }

  return <div className="page workspace-settings">
    <PageHeading title={t("Settings")} />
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
