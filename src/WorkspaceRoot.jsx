import { uid } from "./uid.js";
import React, { useEffect, useRef, useState } from "react";
import { Languages } from "lucide-react";
import { App } from "./App";
import { useLanguage } from "./language";
import { api, jsonOptions, WorkspaceClient, uploadOriginal, clearDeletedAccountCache } from "./workspaceClient";
import { isPagedDocument, loadDocumentFile } from "./studyContext";
import { AuthShowcase } from "./components/AuthShowcase";
import logoUrl from "./assets/logo.svg";

const authEventKey = "ailearner-account-change";
function announceAccountChange(deletedUser) {
  try { localStorage.setItem(authEventKey, deletedUser ? "deleted/" + deletedUser : uid()); } catch {}
}

export function WorkspaceRoot() {
  const { language, toggleLanguage, t } = useLanguage();
  const activeClient = useRef(null);
  const sessionCheck = useRef(0);
  const zh = language === "zh",
    label = (cn, en) => (zh ? cn : en);
  const [step, setStep] = useState("loading"),
    [register, setRegister] = useState(false),
    [status, setStatus] = useState({});
  const [missingOriginals, setMissingOriginals] = useState(0);
  const [client, setClient] = useState(null),
    [username, setUsername] = useState(""),
    [error, setError] = useState(""),
    [notice, setNotice] = useState(""),
    [busy, setBusy] = useState(false);
  const demo =
    location.protocol === "file:" ||
    document.documentElement.hasAttribute("data-offline-demo") ||
    new URLSearchParams(location.search).get("demo") === "1";
  function showLogin(message = "", notice = "") {
    activeClient.current = null;
    setClient(null);
    setUsername("");
    setStatus({});
    setMissingOriginals(0);
    setRegister(false);
    setError(message);
    setNotice(notice);
    setStep("account");
    location.hash = "home";
  }
  async function load(id, username) {
    const snapshot = await api("workspace", {}, id);
    let c;
    c = new WorkspaceClient(id, snapshot, (next) => {
      if (activeClient.current === c) setStatus(next);
    });
    activeClient.current = c;
    setUsername(username);
    setClient(c);
    setStep("workspace");
    void c.flush();
  }
  async function boot() {
    setStep("loading");
    setError("");
    try {
      const { user, username } = await api("session");
      if (user) await load(user, username);
      else setStep("account");
    } catch (err) {
      setError(err.message);
      setStep("offline");
    }
  }
  useEffect(() => {
    if (!demo) void boot();
  }, []);
  useEffect(() => {
    const unload = (e) => {
      if (client?.queue.length) {
        e.preventDefault();
        e.returnValue = "";
      }
    };
    const online = () => {
      if (client && !client.failed?.status) void client.retry();
    };
    window.addEventListener("beforeunload", unload);
    window.addEventListener("online", online);
    return () => {
      window.removeEventListener("beforeunload", unload);
      window.removeEventListener("online", online);
    };
  }, [client]);
  async function refreshSession(client) {
    if (activeClient.current !== client) return;
    const request = ++sessionCheck.current;
    try {
      const {user, username} = await api("session");
      if (activeClient.current !== client || request !== sessionCheck.current) return;
      if (user === client.user) {
        setUsername(username);
        return;
      }
      showLogin(user ? "" : "Please sign in again.");
      if (user) {
        setStep("loading");
        try { await load(user, username); }
        catch (err) {setError(err.message);setStep("offline");}
      }
    } catch { /* A disconnected tab keeps its own pending edits. */ }
  }
  async function renameAccount(values) {
    try {
      const result = await api("account/username", jsonOptions("POST", values), client.user);
      if (activeClient.current === client) setUsername(result.username);
      announceAccountChange();
      void refreshSession(client);
    } catch (err) {
      if (err.status === 409) await refreshSession(client);
      throw err;
    }
  }
  async function deleteCurrentAccount(currentPassword) {
    const result = await api("account", jsonOptions("DELETE", {currentPassword, confirmed:true}), client.user);
    client.discardDeletedAccount();
    announceAccountChange(client.user);
    if (!activeClient.current || activeClient.current === client) {
      showLogin("", result.filesPending ? "Account deleted. Uploaded files are being removed." : "Your account has been deleted.");
    }
  }
  useEffect(() => {
    if (demo) return;
    const checkSession = () => { if (client) void refreshSession(client); };
    const changed = (event) => {
      if (event.key !== authEventKey) return;
      if (event.newValue?.startsWith("deleted/")) {
        const id = event.newValue.slice("deleted/".length);
        if (client?.user === id) client.discardDeletedAccount();
        else clearDeletedAccountCache(id);
      }
      checkSession();
    };
    const invalid = (event) => {if (event.detail === client?.user) checkSession();};
    const visible = () => {if (!document.hidden) void checkSession();};
    window.addEventListener("storage", changed);
    window.addEventListener("focus", checkSession);
    window.addEventListener("ailearner-session-invalid", invalid);
    document.addEventListener("visibilitychange", visible);
    return () => {
      window.removeEventListener("storage", changed);
      window.removeEventListener("focus", checkSession);
      window.removeEventListener("ailearner-session-invalid", invalid);
      document.removeEventListener("visibilitychange", visible);
    };
  }, [client]);
  async function submit(e) {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const body = { username: data.get("username"), password: data.get("password") };
      if (register && data.has("import")) {
        const legacy = JSON.parse(localStorage.getItem("learning-v1"));
        delete legacy.ai;
        body.previousWorkspace = legacy;
      }
      const { id, username } = await api(register ? "register" : "login", jsonOptions("POST", body));
      announceAccountChange();
      let missing = 0;
      for (const doc of body.previousWorkspace?.documents || []) {
        if (doc.demo || doc.trash || !isPagedDocument(doc.type)) continue;
        try {
          const file = await loadDocumentFile(doc.id);
          if (file) await uploadOriginal(doc.id, file, id);
          else missing++;
        } catch {
          missing++;
        }
      }
      setMissingOriginals(missing);
      await load(id, username);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }
  if (demo) return <App />;
  if (step === "workspace")
    return (
      <>
        <App key={client.user} initialWorkspace={client.state} client={client} username={username}
          onChangeUsername={renameAccount}
          onChangePassword={values => api("account/password", jsonOptions("POST", values), client.user)}
          onDeleteAccount={deleteCurrentAccount}
          onLogout={async () => {
            await client.flush();
            if (client.queue.length) return;
            try {
              await api("logout", jsonOptions("POST", {}), client.user);
              showLogin();
              announceAccountChange();
            } catch (err) {
              setStatus({ message: err.message });
            }
          }}
        />
        {missingOriginals > 0 && (
          <div className="db-status" role="status">
            {label(
              "有 " + missingOriginals + " 份导入文档缺少原件，打开文档时可重新选择。",
              missingOriginals + " imported documents need their original file. Open the document to reselect it.",
            )}
            <button onClick={() => setMissingOriginals(0)}>{label("知道了", "Dismiss")}</button>
          </div>
        )}
        {(status.saving || status.message) && (
          <div className="db-status" role="status">
            {status.saving ? label("正在保存…", "Saving…") : t(status.message)}
            {status.message && (
              <>
                <button onClick={() => client.retry()}>{label("重试", "Retry")}</button>
                <button onClick={() => client.exportPending()}>{label("导出当前更改", "Export changes")}</button>
              </>
            )}
            {status.conflict && (
              <button
                onClick={() => {
                  client.exportPending();
                  sessionStorage.removeItem(client.key);
                  client.queue = [];
                  location.reload();
                }}
              >
                {label("备份更改并载入新版", "Back up and reload")}
              </button>
            )}
          </div>
        )}
      </>
    );
  const legacy = !!localStorage.getItem("learning-v1");
  return (
    <main className="account-page">
      <div className="account-left">
        <header className="account-topbar">
          <div className="brand">
            <span className="brand-mark" aria-hidden="true" style={{ "--brand-image": `url("${logoUrl}")` }} />
            <strong>AILearner</strong>
          </div>
          <button type="button" className="language-toggle" onClick={toggleLanguage}>
            <Languages size={15} aria-hidden="true" />
            <span>{zh ? "EN" : "中文"}</span>
          </button>
        </header>
        <section className="account-panel">
          {step === "loading" ? (
            <p role="status">{label("正在读取学习空间…", "Opening workspace…")}</p>
          ) : step === "offline" ? (
            <>
              <h1>{label("无法连接后端", "Backend unavailable")}</h1>
              <p className="account-subtitle" role="alert">{t(error)}</p>
              <button className="btn primary account-submit" onClick={boot}>
                {label("重试", "Retry")}
              </button>
            </>
          ) : (
            <form key={register ? "register" : "login"} onSubmit={submit}>
              <div>
                <h1>{register ? label("创建学习账号", "Create an account") : label("欢迎来到 AILearner", "Welcome to AILearner")}</h1>
                <p className="account-subtitle">
                  {register
                    ? label("开启你的专属课程精读、分支问答与练习空间。", "Start your personal workspace for reading, branching Q&A, and practice.")
                    : label("登录学习空间，继续你的课程阅读与思考。", "Sign in to continue reading, discussing, and practicing.")}
                </p>
              </div>
              {notice && <p role="status">{t(notice)}</p>}
              <label>
                {t("Username")}
                <input name="username" type="text" autoComplete="username" autoCapitalize="none" autoCorrect="off"
                  spellCheck={false} required maxLength={register ? 64 : 254} aria-label={t("Username")}
                  aria-describedby={register ? "username-hint" : undefined} />
                {register && <small className="account-hint" id="username-hint">{t("Use 1–32 letters, numbers, dots, hyphens or underscores.")}</small>}
              </label>
              <label>
                {label("密码", "Password")}
                <input
                  name="password"
                  type="password"
                  autoComplete={register ? "new-password" : "current-password"}
                  required
                  minLength={8}
                  placeholder={register ? t("At least 8 characters") : undefined}
                  maxLength={256}
                />
              </label>
              {register && legacy && (
                <label className="check-label">
                  <input type="checkbox" name="import" />
                  {label("导入此浏览器的旧版学习记录", "Import this browser’s previous workspace")}
                </label>
              )}
              {error && <p role="alert" className="account-error">{t(error)}</p>}
              <button disabled={busy} className="btn primary account-submit">
                {register ? label("注册", "Register") : label("登录", "Sign in")}
              </button>
              <div className="account-switch-row">
                <button
                  type="button"
                  className="link"
                  onClick={() => {
                    setRegister(!register);
                    setError("");
                    setNotice("");
                  }}
                >
                  {register ? label("已有账号，去登录", "Sign in instead") : label("创建账号", "Create account")}
                </button>
              </div>
            </form>
          )}
        </section>
      </div>
      <AuthShowcase zh={zh} />
    </main>
  );
}
