import React, {createContext, useContext, useEffect, useState} from "react";
import chinese from "./zh.json";
import {seed} from "./data";
import {legacySeed} from "./legacyExamples.js";

const LanguageContext = createContext(null);
const originals = [seed, legacySeed].map(example => new Map([
  ...example.courses, ...example.chats, ...example.knowledge, ...Object.values(example.summaries).flat(),
].map(item => [item.id, item])));
function isExampleText(item, field) {
  return item && originals.some(byId => byId.has(item.id) && byId.get(item.id)[field] === item[field]);
}

export function LanguageProvider({children}) {
  const [language, setLanguage] = useState(() => {
    try { return localStorage.getItem("ailearner-language") === "en" ? "en" : "zh"; }
    catch { return "zh"; }
  });
  useEffect(() => {
    document.documentElement.lang = language === "zh" ? "zh-CN" : "en";
    try { localStorage.setItem("ailearner-language", language); } catch {}
  }, [language]);
  function t(key, values) {
    if (typeof key !== "string") return key;
    const label = language === "zh" && Object.hasOwn(chinese, key) ? chinese[key] : key;
    return values ? label.replace(/\{(\w+)\}/g, (match, field) => values[field] ?? match) : label;
  }
  function display(item, field) {
    const value = item?.[field];
    return isExampleText(item, field) ? t(value) : value;
  }
  // Search both spellings of built-in examples, including when the interface is in English.
  function aliases(item, field) {
    const value = item?.[field];
    return isExampleText(item, field) && Object.hasOwn(chinese, value) ? chinese[value] : "";
  }
  return <LanguageContext.Provider value={{language, t, display, aliases,
    toggleLanguage: () => setLanguage((old) => old === "zh" ? "en" : "zh")}}>
    {children}
  </LanguageContext.Provider>;
}

export const useLanguage = () => useContext(LanguageContext);
