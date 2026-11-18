import React, {createContext, useContext, useEffect, useState} from "react";
import chinese from "./zh.json";
import {seed} from "./data";

const LanguageContext = createContext(null);
const originals = new Map([...seed.courses, ...seed.chats, ...seed.knowledge,
  ...Object.values(seed.summaries).flat()].map((item) => [item.id, item]));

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
    return originals.get(item?.id)?.[field] === value ? t(value) : value;
  }
  // Search both spellings of built-in examples, including when the interface is in English.
  function aliases(item, field) {
    const value = item?.[field];
    return originals.get(item?.id)?.[field] === value && Object.hasOwn(chinese, value) ? chinese[value] : "";
  }
  return <LanguageContext.Provider value={{language, t, display, aliases,
    toggleLanguage: () => setLanguage((old) => old === "zh" ? "en" : "zh")}}>
    {children}
  </LanguageContext.Provider>;
}

export const useLanguage = () => useContext(LanguageContext);
